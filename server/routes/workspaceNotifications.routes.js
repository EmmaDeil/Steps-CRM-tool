const express = require('express');
const Notification = require('../models/Notification');
const Task = require('../models/Task');
const { authMiddleware } = require('../middleware/auth');
const {
  requireOrganization,
  assertSameOrganization,
  toIdString,
} = require('../middleware/tenantScope');
const { inAppNotificationsEnabled } = require('../utils/notificationPreferences');
const { recomputeProjectCounters } = require('../utils/projectCounters');
const {
  notificationListQueryRules,
  notificationActionRules,
  mongoIdParam,
  validateRequest,
} = require('../middleware/tasksValidation');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.use(authMiddleware, requireOrganization);

function serializeNotification(doc, userIdStr) {
  const isRead = Array.isArray(doc.readBy)
    ? doc.readBy.some((id) => id && toIdString(id) === userIdStr)
    : false;
  return {
    _id: toIdString(doc._id),
    id: toIdString(doc._id),
    title: doc.title,
    message: doc.message,
    type: doc.type || 'info',
    eventType: doc.eventType || doc.category || 'system',
    category: doc.category || 'general',
    source: doc.source || 'system',
    link: doc.link || null,
    relatedTask: doc.relatedTask || null,
    relatedProject: doc.relatedProject || null,
    relatedUser: doc.relatedUser || null,
    priority: doc.priority || 'normal',
    metadata: doc.metadata || {},
    createdAt: doc.createdAt,
    read: isRead,
    isRead,
  };
}

function buildVisibleFilter(req, { unreadOnly = false, tasksOnly = false } = {}) {
  const now = new Date();
  const userId = req.user._id;
  const userIdStr = toIdString(userId);

  const andClauses = [
    { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
    { dismissedBy: { $ne: userId } },
  ];

  if (tasksOnly) {
    andClauses.push({ organizationId: req.organizationId, targetUser: userId, category: 'tasks' });
  } else {
    // Scope tenant notifications strictly to req.organizationId while keeping legacy CRM
    // global/system notifications (organizationId == null) visible inside the default org.
    const visibilityOr = [
      { organizationId: req.organizationId, targetUser: userId },
      { organizationId: req.organizationId, targetUser: null },
    ];
    if (req.organization?.isDefault) {
      visibilityOr.push(
        { organizationId: null, targetUser: userId },
        { organizationId: null, targetUser: null },
      );
    }
    andClauses.push({ $or: visibilityOr });
  }

  if (unreadOnly) {
    andClauses.push({ readBy: { $ne: userId } });
  }

  return { filter: { $and: andClauses }, userIdStr };
}

// GET /api/notifications (preserves { notifications } shape for existing NotificationCenter)
router.get(
  '/',
  notificationListQueryRules,
  asyncHandler(async (req, res) => {
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
    const skip = Math.max(0, Number(req.query.skip) || 0);
    const unreadOnly = String(req.query.unreadOnly) === 'true';
    const tasksOnly = String(req.query.category) === 'tasks';

    if (!(await inAppNotificationsEnabled(req.user._id))) {
      return res.json({ success: true, notifications: [], unreadCount: 0, total: 0 });
    }

    const { filter, userIdStr } = buildVisibleFilter(req, { unreadOnly, tasksOnly });
    const { filter: unreadFilter } = buildVisibleFilter(req, { unreadOnly: true, tasksOnly });

    const [docs, unreadCount, total] = await Promise.all([
      Notification.find(filter)
        .populate('relatedTask', 'title status priority dueDate')
        .populate('relatedProject', 'name color status')
        .populate('relatedUser', 'firstName lastName fullName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments(unreadFilter),
      Notification.countDocuments(filter),
    ]);

    res.json({
      success: true,
      notifications: docs.map((d) => serializeNotification(d, userIdStr)),
      unreadCount,
      total,
    });
  }),
);

// GET /api/notifications/unread-count
router.get(
  '/unread-count',
  asyncHandler(async (req, res) => {
    const tasksOnly = String(req.query.category) === 'tasks';
    const { filter } = buildVisibleFilter(req, { unreadOnly: true, tasksOnly });
    const count = await Notification.countDocuments(filter);
    res.json({ success: true, count });
  }),
);

function assertNotificationAccessible(req, notification) {
  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }
  const userIdStr = toIdString(req.user._id);
  const targetStr = notification.targetUser ? toIdString(notification.targetUser) : null;
  if (targetStr && targetStr !== userIdStr) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }
  if (notification.organizationId) {
    assertSameOrganization(req, notification, 'Notification');
  } else if (!req.organization?.isDefault) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }
}

async function handleMarkRead(req, res) {
  const existing = await Notification.findById(req.params.id);
  assertNotificationAccessible(req, existing);

  const userId = req.user._id;
  await Notification.updateOne(
    { _id: existing._id },
    { $addToSet: { readBy: userId }, $pull: { dismissedBy: userId } },
  );

  res.json({ success: true, message: 'Notification marked as read' });
}

router.patch('/:id/read', mongoIdParam('id'), validateRequest, asyncHandler(handleMarkRead));
router.put('/:id/read', mongoIdParam('id'), validateRequest, asyncHandler(handleMarkRead));

// PUT /api/notifications/mark-all-read
router.put(
  '/mark-all-read',
  asyncHandler(async (req, res) => {
    const tasksOnly = String(req.query.category) === 'tasks';
    const { filter } = buildVisibleFilter(req, { unreadOnly: true, tasksOnly });
    await Notification.updateMany(filter, { $addToSet: { readBy: req.user._id } });
    res.json({ success: true, message: 'All notifications marked as read' });
  }),
);

// POST /api/notifications/clear-all (preserves existing CRM endpoint)
router.post(
  '/clear-all',
  asyncHandler(async (req, res) => {
    const { filter } = buildVisibleFilter(req, { unreadOnly: false, tasksOnly: false });
    await Notification.updateMany(filter, {
      $addToSet: { readBy: req.user._id, dismissedBy: req.user._id },
    });
    res.json({ success: true, message: 'Notifications cleared' });
  }),
);

// PUT /api/notifications/:id/action
router.put(
  '/:id/action',
  notificationActionRules,
  asyncHandler(async (req, res) => {
    const existing = await Notification.findById(req.params.id);
    assertNotificationAccessible(req, existing);

    const { action } = req.body;
    const updateOps = { $addToSet: { readBy: req.user._id } };
    if (action === 'dismiss') {
      updateOps.$addToSet.dismissedBy = req.user._id;
    }
    await Notification.updateOne({ _id: existing._id }, updateOps);

    let updatedTask = null;
    if (action === 'complete' && existing.relatedTask) {
      const task = await Task.findById(existing.relatedTask);
      assertSameOrganization(req, task, 'Task');
      task.status = 'done';
      await task.save();
      if (task.projectId) {
        await recomputeProjectCounters(req.organizationId, task.projectId);
      }
      updatedTask = task;
    }

    res.json({
      success: true,
      message: action === 'complete' ? 'Task marked as complete' : 'Notification updated',
      task: updatedTask,
    });
  }),
);

// DELETE /api/notifications/:id
router.delete(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const existing = await Notification.findById(req.params.id);
    assertNotificationAccessible(req, existing);

    if (existing.targetUser && toIdString(existing.targetUser) === toIdString(req.user._id)) {
      await existing.deleteOne();
    } else {
      await Notification.updateOne(
        { _id: existing._id },
        { $addToSet: { readBy: req.user._id, dismissedBy: req.user._id } },
      );
    }

    res.json({ success: true, message: 'Notification deleted' });
  }),
);

router.use(errorHandler);

module.exports = router;
