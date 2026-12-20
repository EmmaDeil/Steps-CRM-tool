const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true },
  timezone: { type: String, required: true },
  status: { type: String, enum: ['present', 'late'], required: true },
  checkInTime: { type: Date, required: true },
  checkOutTime: { type: Date, default: null },
  checkoutAssessment: {
    type: new mongoose.Schema({
      early: { type: Boolean, required: true },
      scheduledEndTime: { type: String, required: true },
      timezone: { type: String, required: true },
    }, { _id: false }),
    default: null,
  },
  open: { type: Boolean, default: true },
  // Offline actions use a device-claimed time; the server receipt time is kept so admins can review them.
  offline: { type: Boolean, default: false },
  recordedAt: { type: Date },
  checkOutOffline: { type: Boolean, default: false },
  checkOutRecordedAt: { type: Date },
  clientRequestId: { type: String },
  checkOutRequestId: { type: String },
}, { timestamps: true, collection: 'attendance_checkins' });

schema.index({ employee: 1, date: 1 }, { unique: true });
schema.index({ employee: 1, open: 1 }, { unique: true, partialFilterExpression: { open: true } });

schema.index({ user: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });
schema.index({ user: 1, checkOutRequestId: 1 }, { unique: true, partialFilterExpression: { checkOutRequestId: { $type: 'string' } } });

module.exports = mongoose.model('AttendanceCheckIn', schema);
