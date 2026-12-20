const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  employeeName: { type: String, required: true },
  date: { type: String, required: true },
  schedule: { type: mongoose.Schema.Types.Mixed, required: true },
  checkInTime: { type: Date, required: true },
  checkOutTime: { type: Date, required: true },
  reason: { type: String, required: true, maxlength: 1000 },
  requestedArrangement: { type: String, enum: ['On-site', 'Hybrid', 'Remote'] },
  authoritativeArrangement: { type: mongoose.Schema.Types.Mixed },
  managerApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  managerApprovedEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  managerApprovedAt: Date,
  managerReviewNote: { type: String, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
  reviewNote: { type: String, maxlength: 1000 },
}, { timestamps: true });

schema.index({ user: 1, createdAt: -1 });
schema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('AttendanceRegularization', schema);
