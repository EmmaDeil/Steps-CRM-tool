const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  employeeName: { type: String, required: true },
  type: { type: String, enum: ['remote', 'hybrid', 'on-site', 'work-from-home', 'half-day'], required: true },
  date: { type: String, required: true },
  timezone: { type: String, required: true },
  graceMinutes: { type: Number, required: true, min: 0, max: 1439 },
  startTime: String,
  endTime: String,
  reason: { type: String, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  active: { type: Boolean, default: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
}, { timestamps: true });

schema.index({ employee: 1, date: 1, type: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('AttendanceWorkRequest', schema);
