const AuditLog = require('../models/AuditLog');
const ArchivedLog = require('../models/ArchivedLog');

async function removeUserAuditDetails(userId, session) {
  const filter = { 'actor.userId': String(userId) };
  const update = { $unset: { 'actor.profilePicture': 1, loginLocation: 1 }, $set: { 'actor.photoCaptured': false } };
  await AuditLog.updateMany(filter, update, { session });
  await ArchivedLog.updateMany(filter, update, { session });
}

async function removeAttendanceLocation(employeeId, session) {
  const filter = { action: 'Attendance Check-in', 'metadata.employeeId': String(employeeId) };
  const update = { $unset: { attendanceLocation: 1 } };
  await AuditLog.updateMany(filter, update, { session });
  await ArchivedLog.updateMany(filter, update, { session });
}

module.exports = { removeUserAuditDetails, removeAttendanceLocation };
