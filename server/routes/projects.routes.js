const express = require('express');
const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');
const {
  requireOrganization,
  requireOrgRole,
  scopeQuery,
  scopeWorkspaceUsers,
  assertSameOrganization,
  toIdString,
} = require('../middleware/tenantScope');
const {
  projectCreateRules,
  projectUpdateRules,
  collaboratorRules,
  mongoIdParam,
  validateRequest,
} = require('../middleware/tasksValidation');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');
const { createTaskNotification } = require('../utils/taskNotifications');

const router = express.Router();

router.use(authMiddleware, requireOrganization);

const USER_POPULATE_FIELDS = 'firstName lastName fullName email profilePicture organizationRole role';

function pickProjectFields(body) {
  const allowed = ['name', 'description', 'color', 'status', 'startDate', 'endDate'];
  const result = {};
  for (const field of allowed) {
    if (body[field] !== undefined) {
      if (field === 'startDate' || field === 'endDate') {
        result[field] = body[field] ? new Date(body[field]) : null;
      } else {
        result[field] = body[field];
      }
    }
  }
  return result;
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/projects
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = scopeQuery(req);
    const { search, status } = req.query;

    if (status && ['planning', 'active', 'on-hold', 'completed', 'archived'].includes(String(status))) {
      filter.status = String(status);
    }

    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: pattern }, { description: pattern }];
    }

    const projects = await Project.find(filter)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .populate('collaborators', USER_POPULATE_FIELDS)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: projects });
  }),
);

// GET /api/projects/:id
router.get(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .populate('collaborators', USER_POPULATE_FIELDS)
      .lean();

    assertSameOrganization(req, project, 'Project');

    const tasks = await Task.find(scopeQuery(req, { projectId: project._id }))
      .populate('assignee', USER_POPULATE_FIELDS)
      .sort({ status: 1, position: 1, createdAt: -1 })
      .lean();

    res.json({ success: true, data: { ...project, tasks } });
  }),
);

// POST /api/projects
router.post(
  '/',
  requireOrgRole('admin', 'manager'),
  projectCreateRules,
  asyncHandler(async (req, res) => {
    const payload = pickProjectFields(req.body);
    const project = await Project.create({
      ...payload,
      organizationId: req.organizationId,
      createdBy: req.user._id,
    });

    const populated = await Project.findById(project._id)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .populate('collaborators', USER_POPULATE_FIELDS)
      .lean();

    res.status(201).json({ success: true, data: populated });
  }),
);

// PUT /api/projects/:id
router.put(
  '/:id',
  requireOrgRole('admin', 'manager'),
  projectUpdateRules,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    assertSameOrganization(req, project, 'Project');

    const updates = pickProjectFields(req.body);
    Object.assign(project, updates);
    await project.save();

    if (updates.name) {
      await Task.updateMany(
        scopeQuery(req, { projectId: project._id }),
        { $set: { project: project.name } },
      );
    }

    const populated = await Project.findById(project._id)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .populate('collaborators', USER_POPULATE_FIELDS)
      .lean();

    res.json({ success: true, data: populated });
  }),
);

// DELETE /api/projects/:id
router.delete(
  '/:id',
  requireOrgRole('admin', 'manager'),
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    assertSameOrganization(req, project, 'Project');

    await Task.updateMany(
      scopeQuery(req, { projectId: project._id }),
      { $set: { projectId: null, project: '' } },
    );
    await project.deleteOne();

    res.json({ success: true, message: 'Project deleted successfully' });
  }),
);

// POST /api/projects/:id/collaborators
router.post(
  '/:id/collaborators',
  collaboratorRules,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    assertSameOrganization(req, project, 'Project');

    const canManage =
      toIdString(project.createdBy) === toIdString(req.user._id) ||
      ['admin', 'manager'].includes(req.organizationRole);
    if (!canManage) {
      throw new AppError('Not authorized to manage collaborators', 403, 'FORBIDDEN');
    }

    const targetUser = await User.findOne(scopeWorkspaceUsers(req, { _id: req.body.userId })).select('_id').lean();
    if (!targetUser) {
      throw new AppError('User not found in this organization', 404, 'USER_NOT_FOUND');
    }

    const alreadyAdded = project.collaborators.some((id) => toIdString(id) === toIdString(targetUser._id));
    if (alreadyAdded) {
      throw new AppError('User is already a collaborator', 400, 'ALREADY_COLLABORATOR');
    }

    project.collaborators.push(targetUser._id);
    await project.save();

    createTaskNotification({
      organizationId: req.organizationId,
      targetUser: targetUser._id,
      eventType: 'project_updated',
      type: 'info',
      title: `Added to project: ${project.name}`,
      message: `You were added as a collaborator on "${project.name}".`,
      link: `/home?projectId=${project._id}`,
      relatedProject: project._id,
      relatedUser: req.user._id,
    }).catch(() => {});

    const populated = await Project.findById(project._id)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .populate('collaborators', USER_POPULATE_FIELDS)
      .lean();

    res.json({ success: true, data: populated });
  }),
);

// DELETE /api/projects/:id/collaborators/:userId
router.delete(
  '/:id/collaborators/:userId',
  mongoIdParam('id'),
  mongoIdParam('userId'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    assertSameOrganization(req, project, 'Project');

    const canManage =
      toIdString(project.createdBy) === toIdString(req.user._id) ||
      ['admin', 'manager'].includes(req.organizationRole);
    if (!canManage) {
      throw new AppError('Not authorized to manage collaborators', 403, 'FORBIDDEN');
    }

    project.collaborators = project.collaborators.filter(
      (id) => toIdString(id) !== String(req.params.userId),
    );
    await project.save();

    const populated = await Project.findById(project._id)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .populate('collaborators', USER_POPULATE_FIELDS)
      .lean();

    res.json({ success: true, data: populated });
  }),
);

router.use(errorHandler);

module.exports = router;
