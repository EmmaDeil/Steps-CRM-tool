const mongoose = require('mongoose');
const { captureAuditContext, hideAuditPhoto } = require('../utils/auditContext');

const auditLogSchema = new mongoose.Schema({
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
  actor: {
    userId: String,
    userName: String,
    userEmail: String,
    initials: String,
    role: String,
    department: String,
    jobTitle: String,
    identitySource: { type: String, enum: ['authenticated', 'unverified'] },
    photoCaptured: Boolean,
    profilePicture: { type: String, select: false },
  },
  action: {
    type: String,
    required: true,
    enum: [
      'Login',
      'Logout',
      'Failed Login',
      'Config Update',
      'User Created',
      'User Updated',
      'User Deleted',
      'Role Changed',
      'Access Denied',
      'Export',
      'API Key',
      'Password Reset',
      'MFA Enabled',
      'MFA Disabled',
      'Session Terminated',
      'Other',
      'Backup',
      'Restore',
      'Import',
      'Export',
      'Approval Flow',
      'Approval',
      'Attendance Check-in',
      'Attendance Check-out',
      'Attendance Regularization',
      'Attendance Work Request',
    ],
  },
  actionColor: {
    type: String,
    enum: ['blue', 'purple', 'red', 'orange', 'green', 'gray'],
    default: 'blue',
  },
  ipAddress: {
    type: String,
    required: true,
  },
  ipSource: { type: String, enum: ['direct', 'unavailable'] },
  userAgent: String,
  description: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ['Success', 'Failed', 'Warning'],
    default: 'Success',
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
  },
  attendanceLocation: {
    type: mongoose.Schema.Types.Mixed,
    select: false,
  },
  loginLocation: {
    type: mongoose.Schema.Types.Mixed,
    select: false,
  },
  eventSource: { type: String, enum: ['server', 'client-submitted'] },
}, {
  timestamps: true,
  toJSON: { transform: hideAuditPhoto },
});

auditLogSchema.pre('validate', function () {
  if (!this.isNew) return;
  if (!this.eventSource) this.eventSource = 'server';
  captureAuditContext(this);
});

// Indexes for efficient queries
auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ 'actor.userId': 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ status: 1, timestamp: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
