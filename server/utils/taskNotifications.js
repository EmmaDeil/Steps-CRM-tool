const Notification = require('../models/Notification');
const { inAppNotificationsEnabled } = require('./notificationPreferences');

async function createTaskNotification({
  organizationId,
  targetUser,
  eventType = 'system',
  type = 'info',
  title,
  message,
  link = '/home',
  relatedTask = null,
  relatedProject = null,
  relatedUser = null,
  priority = 'normal',
  sourceKey = null,
  source = 'tasks',
  metadata = {},
}) {
  if (!organizationId || !targetUser || !title || !message) {
    return { created: false, reason: 'missing-fields' };
  }

  const allowed = await inAppNotificationsEnabled(targetUser);
  if (!allowed) {
    return { created: false, skipped: true };
  }

  if (sourceKey) {
    const existing = await Notification.findOne({
      organizationId,
      targetUser,
      sourceKey,
    })
      .select('_id')
      .lean();
    if (existing) {
      return { created: false, duplicate: true, notification: existing };
    }
  }

  try {
    const doc = await Notification.create({
      organizationId,
      targetUser,
      eventType,
      type,
      category: 'tasks',
      source,
      sourceKey: sourceKey || null,
      title,
      message,
      link,
      relatedTask,
      relatedProject,
      relatedUser,
      priority,
      metadata,
    });
    return { created: true, notification: doc };
  } catch (err) {
    if (err?.code === 11000) {
      return { created: false, duplicate: true };
    }
    throw err;
  }
}

module.exports = { createTaskNotification };
