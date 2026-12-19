const mongoose = require('mongoose');
const { hideAuditPhoto } = require('../utils/auditContext');

const archivedLogSchema = new mongoose.Schema({
  // Original audit log data
  actor: {
    userId: String,
    userName: String,
    userEmail: String,
    initials: String,
    role: String,
    department: String,
    jobTitle: String,
    identitySource: String,
    photoCaptured: Boolean,
    profilePicture: { type: String, select: false },
  },
  action: { type: String, required: true },
  actionColor: String,
  ipAddress: { type: String, required: true },
  ipSource: String,
  userAgent: String,
  description: { type: String, required: true },
  status: { type: String, enum: ['Success', 'Failed', 'Warning'], required: true },
  metadata: { type: mongoose.Schema.Types.Mixed },
  attendanceLocation: { type: mongoose.Schema.Types.Mixed, select: false },
  loginLocation: { type: mongoose.Schema.Types.Mixed, select: false },
  eventSource: String,
  timestamp: { type: Date, required: true },
  
  // Archive metadata
  archiveDate: { type: Date, default: Date.now },
  originalId: { type: mongoose.Schema.Types.ObjectId, required: true },
  archiveBatch: String,
  compressed: { type: Boolean, default: false },
  compressedSize: Number,
  originalSize: Number,
}, {
  timestamps: false, // Don't add createdAt/updatedAt since we preserve original timestamp
  toJSON: { transform: hideAuditPhoto },
});

// Index for faster queries
archivedLogSchema.index({ timestamp: -1 });
archivedLogSchema.index({ archiveDate: -1 });
archivedLogSchema.index({ 'actor.userName': 1 });
archivedLogSchema.index({ action: 1 });
archivedLogSchema.index({ archiveBatch: 1 });

module.exports = mongoose.model('ArchivedLog', archivedLogSchema);
