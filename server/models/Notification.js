const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    type: { type: String, enum: ['info', 'success', 'warning', 'error'], default: 'info' },
    category: { type: String, default: 'general' },
    source: { type: String, default: 'system' },
    sourceKey: { type: String, default: null, index: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    targetUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
    eventType: {
      type: String,
      enum: [
        'task_assigned',
        'task_updated',
        'task_completed',
        'task_overdue',
        'deadline_approaching',
        'project_created',
        'project_updated',
        'team_invite',
        'comment_added',
        'mention',
        'system',
        null,
      ],
      default: null,
    },
    link: { type: String, default: null },
    relatedTask: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    relatedProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    relatedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    dismissedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

NotificationSchema.index({ createdAt: -1 });
NotificationSchema.index({ targetUser: 1, createdAt: -1 });
NotificationSchema.index({ organizationId: 1, targetUser: 1, createdAt: -1 });
// Race-free idempotency for scheduled/triggered task notifications when sourceKey is provided.
NotificationSchema.index(
  { organizationId: 1, targetUser: 1, sourceKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      organizationId: { $type: 'objectId' },
      targetUser: { $type: 'objectId' },
      sourceKey: { $type: 'string' },
    },
  },
);

module.exports = mongoose.model('Notification', NotificationSchema);
