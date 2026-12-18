const express = require('express');
const mongoose = require('mongoose');
const { authMiddleware } = require('../middleware/auth');
const Employee = require('../models/Employee');
const LeaveRequest = require('../models/LeaveRequest');
const CheckIn = require('../models/AttendanceCheckIn');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
const { DEFAULT_SCHEDULE, validateSchedule, localTime, isLate, validateLocation, validateClientTime, validateRequestId, teamStatus } = require('../utils/attendance');

const router = express.Router();
router.use(authMiddleware);

async function schedule() {
  const settings = await Settings.findOne().lean();
  const value = settings?.attendanceSchedule || DEFAULT_SCHEDULE;
  const error = validateSchedule(value);
  if (error) throw new Error(`Invalid attendance schedule: ${error}`);
  return value;
}

async function employeeFor(user, session, allowOnLeave = false) {
  const email = user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const query = Employee.find({ email: { $regex: `^${email}$`, $options: 'i' } }).limit(2);
  if (session) query.session(session);
  const employees = await query;
  if (employees.length !== 1) {
    const error = new Error('Your account must match exactly one employee by email. Contact an administrator.');
    error.status = 409;
    throw error;
  }
  if (employees[0].status !== 'Active' && !(allowOnLeave && employees[0].status === 'On Leave')) {
    const error = new Error('Only active employees can check in.');
    error.status = 403;
    throw error;
  }
  return employees[0];
}

function respondError(res, error) {
  if (error.code === 11000) return res.status(409).json({ message: 'Already checked in today or an earlier check-in is still open.' });
  console.error('Attendance error:', error);
  return res.status(error.status || 500).json({ message: error.status ? error.message : 'Attendance operation failed.' });
}

router.get('/', async (req, res) => {
  try {
    const currentSchedule = await schedule();
    const now = new Date();
    const today = localTime(now, currentSchedule.timezone);
    let employee;
    try {
      employee = await employeeFor(req.user, null, true);
    } catch (error) {
      if (req.user.role !== 'Admin' || ![403, 409].includes(error.status)) throw error;
    }
    const ownRecords = employee
      ? await CheckIn.find({ employee: employee._id }).sort({ checkInTime: -1 }).limit(30).lean()
      : [];
    const response = {
      date: today.date,
      schedule: currentSchedule,
      employee: employee ? { id: employee._id, employeeId: employee.employeeId, name: `${employee.firstName} ${employee.lastName}`, canCheckIn: employee.status === 'Active' } : null,
      records: ownRecords,
      openRecord: employee ? await CheckIn.findOne({ employee: employee._id, open: true }).lean() : null,
    };

    if (req.user.role === 'Admin') {
      const [employees, checkins, leaves] = await Promise.all([
        Employee.find({ status: { $in: ['Active', 'On Leave'] } }).lean(),
        CheckIn.find({ date: today.date }).lean(),
        LeaveRequest.find({ status: 'approved', fromDate: { $lte: new Date(`${today.date}T23:59:59.999Z`) }, toDate: { $gte: new Date(`${today.date}T00:00:00.000Z`) } }).lean(),
      ]);
      const leaveEmployees = new Set(leaves.filter(item => item.authenticatedSubmission && item.adminApproved && item.attendanceEmployee).map(item => String(item.attendanceEmployee)));
      const unverifiedLeaveIds = new Set(leaves.filter(item => !item.authenticatedSubmission || !item.adminApproved || !item.attendanceEmployee).map(item => item.employeeId));
      const byEmployee = new Map(checkins.map(item => [String(item.employee), item]));
      response.team = employees.filter(item => !item.startDate || item.startDate.toISOString().slice(0, 10) <= today.date).map(item => {
        const checkin = byEmployee.get(String(item._id));
        const onLeave = leaveEmployees.has(String(item._id));
        const unverified = item.status === 'On Leave' || (item.employeeId && unverifiedLeaveIds.has(item.employeeId));
        const status = teamStatus({ checkIn: checkin, verifiedLeave: onLeave, unverifiedLeave: unverified, now, schedule: currentSchedule });
        return { name: `${item.firstName} ${item.lastName}`, employeeId: item.employeeId, status, checkInTime: checkin?.checkInTime, checkOutTime: checkin?.checkOutTime };
      });
    }
    res.json(response);
  } catch (error) {
    respondError(res, error);
  }
});

router.post('/', async (req, res) => {
  let location;
  let requestId;
  let clientTime;
  const now = new Date();
  try {
    location = validateLocation(req.body.location);
    requestId = validateRequestId(req.body.clientRequestId);
    if (req.body.clientTimestamp !== undefined) clientTime = validateClientTime(req.body.clientTimestamp, now);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
  let session;
  try {
    if (requestId) {
      const existing = await CheckIn.findOne({ user: req.user._id, clientRequestId: requestId }).lean();
      if (existing) return res.json({ message: 'Check-in was already recorded', record: existing });
    }
    session = await mongoose.startSession();
    let record;
    await session.withTransaction(async () => {
      const employee = await employeeFor(req.user, session);
      await Employee.updateOne({ _id: employee._id }, { $inc: { attendanceVersion: 1 } }, { session });
      const currentSchedule = await schedule();
      const checkInTime = clientTime || now;
      const date = localTime(checkInTime, currentSchedule.timezone).date;
      const result = await CheckIn.create([{
        employee: employee._id, user: req.user._id, date, timezone: currentSchedule.timezone,
        status: isLate(checkInTime, currentSchedule) ? 'late' : 'present', checkInTime,
        ...(clientTime && { offline: true, recordedAt: now }),
        ...(requestId && { clientRequestId: requestId }),
      }], { session });
      record = result[0];
      await AuditLog.create([{
        actor: { userId: String(req.user._id), userName: req.user.fullName, userEmail: req.user.email },
        action: 'Attendance Check-in', ipAddress: req.ip || 'Unknown', userAgent: req.get('user-agent'),
        description: `${clientTime ? 'Offline check-in synced' : 'Check-in'} for ${employee.firstName} ${employee.lastName}`,
        metadata: {
          employeeId: String(employee._id), checkInId: String(record._id),
          ...(clientTime && { offline: true, claimedTime: clientTime.toISOString(), recordedAt: now.toISOString() }),
        },
        attendanceLocation: location,
      }], { session });
    });
    res.status(201).json({ message: 'Checked in successfully', record });
  } catch (error) {
    respondError(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

router.post('/checkout', async (req, res) => {
  let session;
  const now = new Date();
  try {
    session = await mongoose.startSession();
    let record;
    await session.withTransaction(async () => {
      const employee = await employeeFor(req.user, session, true);
      await Employee.updateOne({ _id: employee._id }, { $inc: { attendanceVersion: 1 } }, { session });
      let checkOutTime = now;
      const offline = req.body?.clientTimestamp !== undefined;
      if (offline) {
        const open = await CheckIn.findOne({ employee: employee._id, open: true }).session(session).lean();
        try {
          checkOutTime = validateClientTime(req.body.clientTimestamp, now, open?.checkInTime);
        } catch (validationError) {
          validationError.status = 400;
          throw validationError;
        }
      }
      record = await CheckIn.findOneAndUpdate(
        { employee: employee._id, open: true },
        { $set: { open: false, checkOutTime, ...(offline && { checkOutOffline: true, checkOutRecordedAt: now }) } },
        { new: true, session }
      );
      if (!record) {
        const error = new Error('No open check-in was found.');
        error.status = 409;
        throw error;
      }
      await AuditLog.create([{
        actor: { userId: String(req.user._id), userName: req.user.fullName, userEmail: req.user.email },
        action: 'Attendance Check-out', ipAddress: req.ip || 'Unknown', userAgent: req.get('user-agent'),
        description: `${offline ? 'Offline check-out synced' : 'Check-out'} for ${employee.firstName} ${employee.lastName}`,
        metadata: {
          employeeId: String(employee._id), checkInId: String(record._id),
          ...(offline && { offline: true, claimedTime: checkOutTime.toISOString(), recordedAt: now.toISOString() }),
        },
      }], { session });
    });
    res.json({ message: 'Checked out successfully', record });
  } catch (error) {
    respondError(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

module.exports = router;
