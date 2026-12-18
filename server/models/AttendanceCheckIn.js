const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true },
  timezone: { type: String, required: true },
  status: { type: String, enum: ['present', 'late'], required: true },
  checkInTime: { type: Date, required: true },
  checkOutTime: { type: Date, default: null },
  open: { type: Boolean, default: true },
}, { timestamps: true, collection: 'attendance_checkins' });

schema.index({ employee: 1, date: 1 }, { unique: true });
schema.index({ employee: 1, open: 1 }, { unique: true, partialFilterExpression: { open: true } });

module.exports = mongoose.model('AttendanceCheckIn', schema);
