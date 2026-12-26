const express = require('express');
const Task = require('../models/Task');
const Project = require('../models/Project');
const User = require('../models/User');
const FileModel = require('../models/File');
const { authMiddleware } = require('../middleware/auth');
const {
  requireOrganization,
  scopeQuery,
  scopeWorkspaceUsers,
  assertSameOrganization,
  toIdString,
} = require('../middleware/tenantScope');
const {
  taskCreateRules,
  taskUpdateRules,
  taskMoveRules,
  taskCommentRules,
  collaboratorRules,
  taskAttachmentRules,
  mongoIdParam,
  validateRequest,
} = require('../middleware/tasksValidation');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');
const { recomputeProjectCounters } = require('../utils/projectCounters');
const { createTaskNotification } = require('../utils/taskNotifications');
const { sendTaskAssignedEmail } = require('../services/email/taskEmailService');

const router = express.Router();

router.use(authMiddleware, requireOrganization);

const USER_FIELDS = 'firstName lastName fullName email profilePicture organizationRole role';

function populateTask(query) {
  return query
    .populate('assignee', USER_FIELDS)
    .populate('createdBy', USER_FIELDS)
    .populate('collaborators', USER_FIELDS)
    .populate('comments.user', USER_FIELDS)
    .populate('projectId', 'name color status');
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function resolveProjectInOrg(req, projectId, fallbackProjectName = '') {
  if (!projectId) {
    return { projectId: null, project: String(fallbackProjectName || '').trim() };
  }
  const project = await Project.findById(projectId).select('_id name organizationId').lean();
  assertSameOrganization(req, project, 'Project');
  return { projectId: project._id, project: project.name };
}

async function ensureUserInOrg(req, userId) {
  if (!userId) return null;
  const user = await User.findOne(scopeWorkspaceUsers(req, { _id: userId }))
    .select('firstName lastName fullName email')
    .lean();
  if (!user) {
    throw new AppError('Assignee not found in this organization', 404, 'USER_NOT_FOUND');
  }
  return user;
}

function pickTaskFields(body) {
  const allowed = ['title', 'description', 'status', 'priority', 'dueDate', 'tags', 'position'];
  const result = {};
  for (const field of allowed) {
    if (body[field] !== undefined) {
      if (field === 'dueDate') {
        result.dueDate = body.dueDate ? new Date(body.dueDate) : null;
      } else if (field === 'tags') {
        result.tags = Array.isArray(body.tags)
          ? [...new Set(body.tags.map((t) => String(t).trim()).filter(Boolean))]
          : [];
      } else if (field === 'position') {
        result.position = Number(body.position) || 0;
      } else {
        result[field] = body[field];
      }
    }
  }
  return result;
}

async function notifyAssignee(req, task, assigneeDoc) {
  if (!assigneeDoc || toIdString(assigneeDoc._id) === toIdString(req.user._id)) return;
  const assignerName =
    req.user.fullName ||
    [req.user.firstName, req.user.lastName].filter(Boolean).join(' ').trim() ||
    req.user.email;
  const recipientName =
    assigneeDoc.fullName ||
    [assigneeDoc.firstName, assigneeDoc.lastName].filter(Boolean).join(' ').trim() ||
    assigneeDoc.email;

  await createTaskNotification({
    organizationId: req.organizationId,
    targetUser: assigneeDoc._id,
    eventType: 'task_assigned',
    type: 'info',
    title: `Task assigned: ${task.title}`,
    message: `${assignerName} assigned "${task.title}" to you.`,
    link: `/home?taskId=${task._id}`,
    relatedTask: task._id,
    relatedProject: task.projectId || null,
    relatedUser: req.user._id,
    priority: task.priority === 'urgent' ? 'urgent' : task.priority === 'high' ? 'high' : 'normal',
  }).catch(() => {});

  if (assigneeDoc.email) {
    sendTaskAssignedEmail({
      email: assigneeDoc.email,
      recipientName,
      taskTitle: task.title,
      projectName: task.project || '',
      priority: task.priority,
      dueDate: task.dueDate,
      assignedBy: assignerName,
    }).catch(() => {});
  }
}

// GET /api/tasks
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = scopeQuery(req);
    const { status, priority, assignee, projectId, search } = req.query;

    if (status && ['todo', 'in-progress', 'review', 'done'].includes(String(status))) {
      filter.status = String(status);
    }
    if (priority && ['low', 'medium', 'high', 'urgent'].includes(String(priority))) {
      filter.priority = String(priority);
    }
    if (assignee && /^[0-9a-fA-F]{24}$/.test(String(assignee))) {
      filter.assignee = String(assignee);
    }
    if (projectId && /^[0-9a-fA-F]{24}$/.test(String(projectId))) {
      filter.projectId = String(projectId);
    }
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: pattern }, { description: pattern }, { project: pattern }, { tags: pattern }];
    }

    const tasks = await populateTask(
      Task.find(filter).sort({ position: 1, createdAt: -1 }),
    ).lean();

    res.json({ success: true, data: tasks });
  }),
);

// GET /api/tasks/summary
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const base = scopeQuery(req);

    const [total, myTasks, completedToday, dueSoon, overdue, byStatus] = await Promise.all([
      Task.countDocuments(base),
      Task.countDocuments({ ...base, assignee: req.user._id }),
      Task.countDocuments({ ...base, status: 'done', updatedAt: { $gte: startOfToday } }),
      Task.countDocuments({ ...base, status: { $ne: 'done' }, dueDate: { $gte: now, $lte: weekFromNow } }),
      Task.countDocuments({ ...base, status: { $ne: 'done' }, dueDate: { $lt: now } }),
      Task.aggregate([
        { $match: { organizationId: req.organizationId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const statusCounts = { todo: 0, 'in-progress': 0, review: 0, done: 0 };
    for (const row of byStatus) {
      if (row._id in statusCounts) statusCounts[row._id] = row.count;
    }

    res.json({
      success: true,
      data: { total, myTasks, completedToday, dueSoon, overdue, statusCounts },
    });
  }),
);

// GET /api/tasks/:id
router.get(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const task = await populateTask(Task.findById(req.params.id)).lean();
    assertSameOrganization(req, task, 'Task');
    res.json({ success: true, data: task });
  }),
);

// POST /api/tasks
router.post(
  '/',
  taskCreateRules,
  asyncHandler(async (req, res) => {
    const fields = pickTaskFields(req.body);
    const defaultStatus = req.organization?.settings?.defaultTaskStatus || 'todo';
    const { projectId, project } = await resolveProjectInOrg(req, req.body.projectId, req.body.project);
    const assigneeDoc = await ensureUserInOrg(req, req.body.assignee);

    const task = await Task.create({
      ...fields,
      status: fields.status || defaultStatus,
      organizationId: req.organizationId,
      createdBy: req.user._id,
      assignee: assigneeDoc ? assigneeDoc._id : null,
      projectId,
      project,
    });

    if (projectId) {
      await recomputeProjectCounters(req.organizationId, projectId);
    }

    if (assigneeDoc) {
      await notifyAssignee(req, task, assigneeDoc);
    }

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.status(201).json({ success: true, data: populated });
  }),
);

// PUT /api/tasks/:id
router.put(
  '/:id',
  taskUpdateRules,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    const prevProjectId = task.projectId ? toIdString(task.projectId) : null;
    const prevAssigneeId = task.assignee ? toIdString(task.assignee) : null;
    const prevStatus = task.status;

    const fields = pickTaskFields(req.body);
    Object.assign(task, fields);

    if (req.body.projectId !== undefined || req.body.project !== undefined) {
      const resolved = await resolveProjectInOrg(
        req,
        req.body.projectId === undefined ? task.projectId : req.body.projectId,
        req.body.project,
      );
      task.projectId = resolved.projectId;
      task.project = resolved.project;
    }

    let newAssigneeDoc = null;
    if (req.body.assignee !== undefined) {
      newAssigneeDoc = await ensureUserInOrg(req, req.body.assignee);
      task.assignee = newAssigneeDoc ? newAssigneeDoc._id : null;
    }

    await task.save();

    const nextProjectId = task.projectId ? toIdString(task.projectId) : null;
    if (prevProjectId) await recomputeProjectCounters(req.organizationId, prevProjectId);
    if (nextProjectId && nextProjectId !== prevProjectId) {
      await recomputeProjectCounters(req.organizationId, nextProjectId);
    }

    if (newAssigneeDoc && toIdString(newAssigneeDoc._id) !== prevAssigneeId) {
      await notifyAssignee(req, task, newAssigneeDoc);
    }

    if (prevStatus !== 'done' && task.status === 'done' && toIdString(task.createdBy) !== toIdString(req.user._id)) {
      createTaskNotification({
        organizationId: req.organizationId,
        targetUser: task.createdBy,
        eventType: 'task_completed',
        type: 'success',
        title: `Task completed: ${task.title}`,
        message: `"${task.title}" was marked as Done.`,
        link: `/home?taskId=${task._id}`,
        relatedTask: task._id,
        relatedProject: task.projectId || null,
        relatedUser: req.user._id,
      }).catch(() => {});
    }

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.json({ success: true, data: populated });
  }),
);

// PATCH /api/tasks/:id/status (lightweight endpoint for optimistic Kanban drag-and-drop)
router.patch(
  '/:id/status',
  taskMoveRules,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    const prevStatus = task.status;
    task.status = req.body.status;
    if (req.body.position !== undefined) {
      task.position = Number(req.body.position) || 0;
    }
    await task.save();

    if (task.projectId && (prevStatus === 'done') !== (task.status === 'done')) {
      await recomputeProjectCounters(req.organizationId, task.projectId);
    }

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.json({ success: true, data: populated });
  }),
);

// DELETE /api/tasks/:id
router.delete(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    const canDelete =
      ['admin', 'manager'].includes(req.organizationRole) ||
      toIdString(task.createdBy) === toIdString(req.user._id);
    if (!canDelete) {
      throw new AppError('Not authorized to delete this task', 403, 'FORBIDDEN');
    }

    const projectId = task.projectId;
    await task.deleteOne();

    if (projectId) {
      await recomputeProjectCounters(req.organizationId, projectId);
    }

    res.json({ success: true, message: 'Task removed' });
  }),
);

// POST /api/tasks/:id/comments
router.post(
  '/:id/comments',
  taskCommentRules,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    task.comments.push({
      user: req.user._id,
      text: req.body.text.trim(),
      createdAt: new Date(),
    });
    await task.save();

    const notifyTargets = new Set(
      [task.assignee, task.createdBy, ...(task.collaborators || [])]
        .map(toIdString)
        .filter((id) => id && id !== toIdString(req.user._id)),
    );

    for (const targetId of notifyTargets) {
      createTaskNotification({
        organizationId: req.organizationId,
        targetUser: targetId,
        eventType: 'comment_added',
        type: 'info',
        title: `New comment on: ${task.title}`,
        message: req.body.text.trim().slice(0, 140),
        link: `/home?taskId=${task._id}`,
        relatedTask: task._id,
        relatedProject: task.projectId || null,
        relatedUser: req.user._id,
      }).catch(() => {});
    }

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.status(201).json({ success: true, data: populated });
  }),
);

// POST /api/tasks/:id/attachments
router.post(
  '/:id/attachments',
  taskAttachmentRules,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    const file = await FileModel.findById(req.body.fileId);
    assertSameOrganization(req, file, 'File');

    const alreadyLinked = task.attachments.some((a) => toIdString(a.fileId) === toIdString(file._id));
    if (!alreadyLinked) {
      task.attachments.push({
        fileId: file._id,
        name: file.originalName,
        mimeType: file.mimeType,
        size: file.size,
        url: `/api/files/${file._id}`,
        uploadedBy: req.user._id,
        uploadedAt: new Date(),
      });
      await task.save();
    }

    if (!file.relatedTaskId) {
      file.relatedTaskId = task._id;
      await file.save();
    }

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.status(201).json({ success: true, data: populated });
  }),
);

// DELETE /api/tasks/:id/attachments/:fileId
router.delete(
  '/:id/attachments/:fileId',
  mongoIdParam('id'),
  mongoIdParam('fileId'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    task.attachments = task.attachments.filter(
      (a) => toIdString(a.fileId) !== String(req.params.fileId),
    );
    await task.save();

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.json({ success: true, data: populated });
  }),
);

// POST /api/tasks/:id/collaborators
router.post(
  '/:id/collaborators',
  collaboratorRules,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    const isAuthorized =
      toIdString(task.assignee) === toIdString(req.user._id) ||
      toIdString(task.createdBy) === toIdString(req.user._id) ||
      ['admin', 'manager'].includes(req.organizationRole);
    if (!isAuthorized) {
      throw new AppError('Not authorized to manage collaborators', 403, 'FORBIDDEN');
    }

    const user = await ensureUserInOrg(req, req.body.userId);
    if (task.collaborators.some((id) => toIdString(id) === toIdString(user._id))) {
      throw new AppError('User is already a collaborator', 400, 'ALREADY_COLLABORATOR');
    }

    task.collaborators.push(user._id);
    await task.save();

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.json({ success: true, data: populated });
  }),
);

// DELETE /api/tasks/:id/collaborators/:userId
router.delete(
  '/:id/collaborators/:userId',
  mongoIdParam('id'),
  mongoIdParam('userId'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    assertSameOrganization(req, task, 'Task');

    const isAuthorized =
      toIdString(task.assignee) === toIdString(req.user._id) ||
      toIdString(task.createdBy) === toIdString(req.user._id) ||
      ['admin', 'manager'].includes(req.organizationRole);
    if (!isAuthorized) {
      throw new AppError('Not authorized to manage collaborators', 403, 'FORBIDDEN');
    }

    task.collaborators = task.collaborators.filter(
      (id) => toIdString(id) !== String(req.params.userId),
    );
    await task.save();

    const populated = await populateTask(Task.findById(task._id)).lean();
    res.json({ success: true, data: populated });
  }),
);

router.use(errorHandler);

module.exports = router;
