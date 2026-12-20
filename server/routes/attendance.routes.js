const express = require('express');
const mongoose = require('mongoose');
const { authMiddleware } = require('../middleware/auth');
const Employee = require('../models/Employee');
const User = require('../models/User');
const LeaveRequest = require('../models/LeaveRequest');
const CheckIn = require('../models/AttendanceCheckIn');
const Regularization = require('../models/AttendanceRegularization');
const WorkRequest = require('../models/AttendanceWorkRequest');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
const Notification = require('../models/Notification');
const { DEFAULT_SCHEDULE, validateSchedule, localTime, isLate, validateLocation, validateClientTime, validateRequestId, teamStatus, scheduleForWorkRequest, assessCheckout, weekDates, weeklyAttendance } = require('../utils/attendance');

const router = express.Router();
router.use(authMiddleware);

const legacySyncDeadline = process.env.ATTENDANCE_LEGACY_SYNC_UNTIL;
if (legacySyncDeadline && !Number.isFinite(Date.parse(legacySyncDeadline))) {
  throw new Error('ATTENDANCE_LEGACY_SYNC_UNTIL must be a valid timestamp');
}

function legacySyncEnabled(now) {
  return Boolean(legacySyncDeadline && now.getTime() < Date.parse(legacySyncDeadline));
}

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

// Best effort after commit: a failed notification must never undo attendance.
async function notifyAttendance(userId, record, event) {
  if (!userId) return; // A missing recipient must never become a broadcast.
  try {
    const checkIn = event === 'check-in';
    const timestamp = new Date(checkIn ? record.checkInTime : record.checkOutTime).toISOString();
    await Notification.create({
      title: checkIn ? 'Welcome' : 'Goodbye',
      message: `Your ${event} was recorded at ${timestamp}.`,
      type: 'success', category: 'attendance', source: 'attendance',
      sourceKey: `attendance:${record._id}:${event}`,
      targetUser: userId,
    });
  } catch (error) {
    console.error('Attendance notification creation failed:', error.message);
  }
}

const normalizeWorkRequestType = (type) => ({
  'work-from-home': 'remote',
  'half-day': 'hybrid',
}[type] || type);

const isHybridRequest = (type) => ['hybrid', 'half-day'].includes(type);

async function employeesVisibleTo(user, employee) {
  const activeFilter = { status: { $in: ['Active', 'On Leave'] } };
  if (user.role === 'Admin') return Employee.find(activeFilter).lean();
  if (!employee) return [];

  const reports = await Employee.find({
    ...activeFilter,
    managerId: String(employee._id),
  }).lean();

  if (reports.length > 0) {
    return [employee.toObject ? employee.toObject() : employee, ...reports.filter(
      (item) => String(item._id) !== String(employee._id),
    )];
  }

  if (employee.department) {
    return Employee.find({
      ...activeFilter,
      department: employee.department,
    }).lean();
  }

  return [employee.toObject ? employee.toObject() : employee];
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
    if (employee) {
      const dates = weekDates(today.date);
      const employeeLeaves = [{ attendanceEmployee: employee._id }];
      if (employee.employeeId) employeeLeaves.push({ employeeId: employee.employeeId });
      const [records, leaves, workRequests] = await Promise.all([
        CheckIn.find({ employee: employee._id, date: { $gte: dates[0], $lte: dates[6] } }).lean(),
        LeaveRequest.find({
          status: 'approved', $or: employeeLeaves,
          fromDate: { $lte: new Date(`${dates[6]}T23:59:59.999Z`) },
          toDate: { $gte: new Date(`${dates[0]}T00:00:00.000Z`) },
        }).lean(),
        WorkRequest.find({ employee: employee._id, status: 'approved', date: { $gte: dates[0], $lte: dates[6] } }).lean(),
      ]);
      response.week = weeklyAttendance({ now, schedule: currentSchedule, employee, records, leaves, workRequests });
    } else {
      response.week = [];
    }

    if (employee || req.user.role === 'Admin') {
      const visibleEmployees = await employeesVisibleTo(req.user, employee);
      const visibleEmployeeIds = visibleEmployees.map(item => item._id);
      const [employees, checkins, leaves, workRequests] = await Promise.all([
        Promise.resolve(visibleEmployees),
        CheckIn.find({ date: today.date }).lean(),
        LeaveRequest.find({ status: 'approved', fromDate: { $lte: new Date(`${today.date}T23:59:59.999Z`) }, toDate: { $gte: new Date(`${today.date}T00:00:00.000Z`) } }).lean(),
        WorkRequest.find({ status: 'approved', date: today.date }).lean(),
      ]);
      const leaveEmployees = new Set(leaves.filter(item => item.authenticatedSubmission && item.adminApproved && item.attendanceEmployee).map(item => String(item.attendanceEmployee)));
      const unverifiedLeaveIds = new Set(leaves.filter(item => !item.authenticatedSubmission || !item.adminApproved || !item.attendanceEmployee).map(item => item.employeeId));
      const byEmployee = new Map(checkins.map(item => [String(item.employee), item]));
      const workByEmployee = new Map();
      workRequests.forEach(item => {
        const key = String(item.employee);
        const requests = workByEmployee.get(key) || {};
        requests[item.type] = item;
        workByEmployee.set(key, requests);
      });
      response.team = employees.filter(item => visibleEmployeeIds.some(id => String(id) === String(item._id)))
        .filter(item => !item.startDate || item.startDate.toISOString().slice(0, 10) <= today.date).map(item => {
        const checkin = byEmployee.get(String(item._id));
        const requests = workByEmployee.get(String(item._id)) || {};
        const onLeave = leaveEmployees.has(String(item._id));
        const unverified = item.status === 'On Leave' || (item.employeeId && unverifiedLeaveIds.has(item.employeeId));
        const hybridRequest = requests.hybrid || requests['half-day'];
        const effectiveArrangement = requests.remote || requests['work-from-home']
          ? 'Remote'
          : hybridRequest
            ? 'Hybrid'
            : requests['on-site']
              ? 'On-site'
              : (item.workArrangement === 'Onsite' ? 'On-site' : item.workArrangement);
        const status = teamStatus({ checkIn: checkin, verifiedLeave: onLeave, unverifiedLeave: unverified, now, schedule: currentSchedule, halfDay: hybridRequest });
        return { id: item._id, name: `${item.firstName} ${item.lastName}`, employeeId: item.employeeId, department: item.department, workArrangement: effectiveArrangement || null, status, checkInTime: checkin?.checkInTime, checkOutTime: checkin?.checkOutTime, checkoutAssessment: checkin?.checkoutAssessment || null, workFromHome: Boolean(requests.remote || requests['work-from-home']), halfDay: hybridRequest ? { startTime: hybridRequest.startTime, endTime: hybridRequest.endTime, timezone: hybridRequest.timezone } : null };
      });
    }
    res.json(response);
  } catch (error) {
    respondError(res, error);
  }
});

router.get('/export', async (req, res) => {
  try {
    const currentSchedule = await schedule();
    const employee = await employeeFor(req.user, null, true).catch((error) => {
      if (req.user.role === 'Admin' && [403, 409].includes(error.status)) return null;
      throw error;
    });
    const visibleEmployees = await employeesVisibleTo(req.user, employee);
    const visibleEmployeeIds = visibleEmployees.map((item) => item._id);
    const startDate = typeof req.query.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.startDate)
      ? req.query.startDate : null;
    const endDate = typeof req.query.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)
      ? req.query.endDate : null;
    const dateQuery = {};
    if (startDate) dateQuery.$gte = startDate;
    if (endDate) dateQuery.$lte = endDate;
    const records = await CheckIn.find({
      employee: { $in: visibleEmployeeIds },
      ...(Object.keys(dateQuery).length ? { date: dateQuery } : {}),
    }).sort({ date: -1, checkInTime: -1 }).lean();
    const employeesById = new Map(visibleEmployees.map((item) => [String(item._id), item]));
    const rows = records.map((record) => {
      const item = employeesById.get(String(record.employee)) || {};
      return {
        date: record.date,
        employee: `${item.firstName || ''} ${item.lastName || ''}`.trim(),
        employeeId: item.employeeId || '',
        department: item.department || '',
        workArrangement: item.workArrangement || '',
        status: record.status,
        checkInTime: record.checkInTime || '',
        checkOutTime: record.checkOutTime || '',
        durationMinutes: record.checkInTime && record.checkOutTime
          ? Math.round((new Date(record.checkOutTime) - new Date(record.checkInTime)) / 60000)
          : '',
      };
    });

    if (String(req.query.format || 'csv').toLowerCase() === 'json') {
      return res.json({ success: true, generatedAt: new Date().toISOString(), timezone: currentSchedule.timezone, rows });
    }

    const headers = ['Date', 'Employee', 'Employee ID', 'Department', 'Work arrangement', 'Status', 'Check-in', 'Check-out', 'Duration (minutes)'];
    const fields = ['date', 'employee', 'employeeId', 'department', 'workArrangement', 'status', 'checkInTime', 'checkOutTime', 'durationMinutes'];
    const escapeCsv = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [headers, ...rows.map((row) => fields.map((field) => row[field]))]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send(`\uFEFF${csv}`);
  } catch (error) {
    respondError(res, error);
  }
});

router.get('/work-requests', async (req, res) => {
  try {
    const employee = await employeeFor(req.user, null, true);
    const currentSchedule = await schedule();
    const reports = await Employee.find({ managerId: String(employee._id) }).select('_id').lean();
    const [own, pending] = await Promise.all([
      WorkRequest.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100).lean(),
      WorkRequest.find({ employee: { $in: reports.map(item => item._id) }, status: 'pending' }).sort({ createdAt: 1 }).limit(100).lean(),
    ]);
    res.json({
      own,
      pending,
      date: localTime(new Date(), currentSchedule.timezone).date,
      timezone: currentSchedule.timezone,
      canRequest: employee.status === 'Active',
      workArrangement: employee.workArrangement === 'Onsite' ? 'On-site' : (employee.workArrangement || null),
    });
  } catch (error) {
    respondError(res, error);
  }
});

router.post('/work-requests', async (req, res) => {
  try {
    const { type, date, startTime, endTime, reason, description } = req.body || {};
    const requestType = normalizeWorkRequestType(type);
    const validDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
    if (!validDate || !['remote', 'hybrid', 'on-site'].includes(requestType)) {
      return res.status(400).json({ message: 'Select Remote, Hybrid, or On-site and a valid date.' });
    }
    const currentSchedule = await schedule();
    if (isHybridRequest(requestType)) {
      const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
      if (!validTime(startTime) || !validTime(endTime) || startTime >= endTime ||
          validateSchedule({ ...currentSchedule, startTime, endTime })) {
        return res.status(400).json({ message: 'Select valid working hours on the same day, allowing for the grace period.' });
      }
      if (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 200 ||
          typeof description !== 'string' || description.trim().length < 3 || description.trim().length > 1000) {
        return res.status(400).json({ message: 'Provide a reason (3–200 characters) and description (3–1000 characters).' });
      }
    }
    const employee = await employeeFor(req.user, null, true);
    const profileArrangement = employee.workArrangement === 'Onsite' ? 'On-site' : employee.workArrangement;
    if (requestType === 'remote' && profileArrangement === 'Remote') {
      return res.status(409).json({ message: 'Your profile is already set to Remote. Request On-site or Hybrid instead.' });
    }
    if (!mongoose.isValidObjectId(employee.managerId) || String(employee._id) === employee.managerId) {
      return res.status(409).json({ message: 'A different manager must be assigned to your employee profile before submitting a request.' });
    }
    const manager = await Employee.findOne({ _id: employee.managerId, status: { $in: ['Active', 'On Leave'] } }).select('_id email').lean();
    if (!manager) return res.status(409).json({ message: 'Your assigned manager is unavailable. Contact an administrator.' });
    const managerEmail = (manager.email || '').trim().toLowerCase();
    const escapedEmail = managerEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const managerEmployees = await Employee.find({ email: { $regex: `^${escapedEmail}$`, $options: 'i' } }).limit(2).lean();
    const managerAccount = await User.findOne({ email: managerEmail, status: 'Active' }).select('_id').lean();
    if (!managerEmail || managerEmployees.length !== 1 || String(managerEmployees[0]._id) !== String(manager._id) || !managerAccount) {
      return res.status(409).json({ message: 'Your manager needs a uniquely matched active account. Contact an administrator.' });
    }
    const request = await WorkRequest.create({
      employee: employee._id, user: req.user._id, employeeName: `${employee.firstName} ${employee.lastName}`,
      type: requestType, date, timezone: currentSchedule.timezone, graceMinutes: currentSchedule.graceMinutes,
      ...(isHybridRequest(requestType) && { startTime, endTime, reason: reason.trim(), description: description.trim() }),
    });
    res.status(201).json({ request });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'A pending or approved request of this type already exists for that day.' });
    respondError(res, error);
  }
});

router.post('/work-requests/:id/review', async (req, res) => {
  const { decision } = req.body || {};
  if (!mongoose.isValidObjectId(req.params.id) || !['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ message: 'Invalid review.' });
  }
  let session;
  try {
    const manager = await employeeFor(req.user, null, true);
    session = await mongoose.startSession();
    let request;
    await session.withTransaction(async () => {
      const pending = await WorkRequest.findOne({ _id: req.params.id, status: 'pending' }).session(session);
      if (!pending) {
        const error = new Error('Request not found or already reviewed.');
        error.status = 409;
        throw error;
      }
      if (String(pending.user) === String(req.user._id)) {
        const error = new Error('You cannot review your own request.');
        error.status = 403;
        throw error;
      }
      const updated = await Employee.updateOne(
        { _id: pending.employee, managerId: String(manager._id) },
        { $inc: { attendanceVersion: 1 } }, { session }
      );
      if (!updated.matchedCount) {
        const error = new Error('Only the employee’s current manager can review this request.');
        error.status = 403;
        throw error;
      }
      request = await WorkRequest.findOneAndUpdate(
        { _id: pending._id, status: 'pending' },
        { $set: { status: decision, active: decision === 'approved', reviewedBy: req.user._id, reviewedAt: new Date() } },
        { new: true, session }
      );
      if (!request) {
        const error = new Error('Request has already been reviewed.');
        error.status = 409;
        throw error;
      }
      let attendanceChange = null;
      if (decision === 'approved' && isHybridRequest(request.type)) {
        const record = await CheckIn.findOne({ employee: request.employee, date: request.date }).session(session);
        if (record) {
          const previousStatus = record.status;
          record.status = isLate(record.checkInTime, scheduleForWorkRequest(await schedule(), request)) ? 'late' : 'present';
          await record.save({ session });
          attendanceChange = { checkInId: String(record._id), previousStatus, status: record.status };
        }
      }
      await AuditLog.create([{
        actor: { userId: String(req.user._id), userName: req.user.fullName, userEmail: req.user.email },
        action: 'Attendance Work Request', ipAddress: req.ip || 'Unknown', userAgent: req.get('user-agent'),
        description: `${decision === 'approved' ? 'Approved' : 'Rejected'} ${request.type} request for ${request.employeeName}`,
        metadata: { requestId: String(request._id), employeeId: String(request.employee), date: request.date, type: request.type, startTime: request.startTime, endTime: request.endTime, timezone: request.timezone, attendanceChange },
      }], { session });
    });
    res.json({ request });
  } catch (error) {
    respondError(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

const arrangementTypes = ['On-site', 'Hybrid', 'Remote'];

function regularizationError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validRegularizationDate(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

// Only an unambiguous active account for the currently assigned employee is eligible.
async function regularizationManager(employee, session) {
  if (!employee || !mongoose.isValidObjectId(employee.managerId) || String(employee._id) === String(employee.managerId)) return null;
  const managerQuery = Employee.findOne({ _id: employee.managerId, status: { $in: ['Active', 'On Leave'] } });
  if (session) managerQuery.session(session);
  const manager = await managerQuery.lean();
  if (!manager?.email || !manager.email.trim()) return null;
  const email = manager.email.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const filter = { email: { $regex: `^${email}$`, $options: 'i' } };
  const employeesQuery = Employee.find(filter).limit(2);
  const usersQuery = User.find({ ...filter, status: 'Active' }).limit(2);
  if (session) { employeesQuery.session(session); usersQuery.session(session); }
  const [employees, users] = await Promise.all([employeesQuery.lean(), usersQuery.lean()]);
  if (employees.length !== 1 || String(employees[0]._id) !== String(manager._id) || users.length !== 1) return null;
  return { employee: manager._id, user: users[0]._id };
}

function regularizationStage(request, manager) {
  if (request.status !== 'pending') return null;
  // Missing legacy fields and approvals from a former manager both require manager review.
  return manager && request.managerApprovedAt &&
    String(request.managerApprovedEmployee) === String(manager.employee) &&
    String(request.managerApprovedBy) === String(manager.user) &&
    String(request.managerApprovedBy) !== String(request.user) ? 'hr' : 'manager';
}

function canReviewRegularization(request, manager, user, stage) {
  if (String(request.user) === String(user._id)) return false;
  if (stage === 'manager') return Boolean(manager && String(manager.user) === String(user._id));
  return stage === 'hr' && isRegularizationReviewer(user) && String(request.managerApprovedBy) !== String(user._id);
}

function isRegularizationReviewer(user) {
  return ['HR', 'Admin'].includes(user.role) || user.attendanceRegularizationReviewer === true;
}

async function regularizationArrangement(employee, date, currentSchedule) {
  const requests = await WorkRequest.find({ employee: employee._id, date, status: 'approved' }).lean();
  const mapping = { remote: 'Remote', 'work-from-home': 'Remote', hybrid: 'Hybrid', 'half-day': 'Hybrid', 'on-site': 'On-site' };
  const values = [...new Set(requests.map(item => mapping[item.type]).filter(Boolean))];
  const profile = employee.workArrangement === 'Onsite' ? 'On-site' : employee.workArrangement;
  const currentProfileArrangement = arrangementTypes.includes(profile) ? profile : null;
  const historical = date < localTime(new Date(), currentSchedule.timezone).date;
  const conflict = values.length > 1 || requests.some(item => !mapping[item.type]);
  return {
    date, timezone: currentSchedule.timezone,
    value: conflict ? null : (values[0] || currentProfileArrangement),
    source: conflict ? 'conflicting-work-requests' : (values.length ? 'approved-work-request' : (currentProfileArrangement ? 'current-employee-profile' : 'unknown')),
    uncertain: conflict || (!values.length && (historical || !currentProfileArrangement)),
    historicalProfileUnavailable: historical,
    currentProfileArrangement,
    workRequestIds: requests.map(item => item._id),
  };
}

router.get('/regularizations/arrangement', async (req, res) => {
  try {
    if (!validRegularizationDate(req.query.date)) return res.status(400).json({ message: 'Provide a valid date in YYYY-MM-DD format.' });
    const employee = await employeeFor(req.user, null, true);
    const currentSchedule = await schedule();
    res.json({ arrangement: await regularizationArrangement(employee, req.query.date, currentSchedule) });
  } catch (error) { respondError(res, error); }
});

router.get('/regularizations', async (req, res) => {
  try {
    let actorEmployee = null;
    try { actorEmployee = await employeeFor(req.user, null, true); } catch (error) {
      if (![403, 409].includes(error.status)) throw error;
    }
    const reports = actorEmployee ? await Employee.find({ managerId: String(actorEmployee._id) }).select('_id').lean() : [];
    const filters = [{ user: req.user._id }];
    if (reports.length) filters.push({ status: 'pending', employee: { $in: reports.map(item => item._id) } });
    if (isRegularizationReviewer(req.user)) filters.push({ status: 'pending' });
    const candidates = await Regularization.find({ $or: filters }).sort({ createdAt: -1 }).lean();
    const managerCache = new Map();
    const visible = [];
    for (const item of candidates) {
      const key = String(item.employee);
      if (!managerCache.has(key)) {
        const employee = await Employee.findOne({ _id: item.employee }).lean();
        managerCache.set(key, await regularizationManager(employee));
      }
      const manager = managerCache.get(key);
      const reviewStage = regularizationStage(item, manager);
      const canReview = canReviewRegularization(item, manager, req.user, reviewStage);
      if (String(item.user) === String(req.user._id) || canReview) {
        visible.push({ ...item, reviewStage, canReview, managerAvailable: Boolean(manager) });
      }
    }
    const records = visible.length ? await CheckIn.find({ $or: visible.map(item => ({ employee: item.employee, date: item.date })) })
      .select('employee date checkInTime checkOutTime status updatedAt').lean() : [];
    const byDay = new Map(records.map(record => [`${record.employee}:${record.date}`, record]));
    res.json({ requests: visible.map(item => ({ ...item, currentRecord: byDay.get(`${item.employee}:${item.date}`) || null })) });
  } catch (error) { respondError(res, error); }
});

router.post('/regularizations', async (req, res) => {
  try {
    const { checkInTime, checkOutTime, reason, requestedArrangement } = req.body || {};
    const start = new Date(checkInTime);
    const end = new Date(checkOutTime);
    if (typeof checkInTime !== 'string' || typeof checkOutTime !== 'string' ||
        !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
        start >= end || end > new Date() || typeof reason !== 'string' ||
        reason.trim().length < 3 || reason.trim().length > 1000 ||
        (requestedArrangement !== undefined && !arrangementTypes.includes(requestedArrangement))) {
      return res.status(400).json({ message: 'Provide valid past check-in and check-out times, a reason (3–1000 characters), and a valid requested arrangement.' });
    }
    const employee = await employeeFor(req.user, null, true);
    const currentSchedule = await schedule();
    const date = localTime(start, currentSchedule.timezone).date;
    if (date !== localTime(end, currentSchedule.timezone).date) {
      return res.status(400).json({ message: 'Check-in and check-out must be on the same date in the attendance schedule timezone.' });
    }
    const authoritativeArrangement = await regularizationArrangement(employee, date, currentSchedule);
    const request = await Regularization.create({
      employee: employee._id, user: req.user._id,
      employeeName: `${employee.firstName} ${employee.lastName}`,
      date, schedule: currentSchedule, checkInTime: start, checkOutTime: end, reason: reason.trim(),
      requestedArrangement, authoritativeArrangement,
    });
    res.status(201).json({ request });
  } catch (error) { respondError(res, error); }
});

router.post('/regularizations/:id/review', async (req, res) => {
  const { decision, note, expectedRecord } = req.body || {};
  if (!mongoose.isValidObjectId(req.params.id) || !['approved', 'rejected'].includes(decision) ||
      (note !== undefined && (typeof note !== 'string' || note.length > 1000))) {
    return res.status(400).json({ message: 'Invalid review.' });
  }
  let session;
  try {
    session = await mongoose.startSession();
    let request;
    await session.withTransaction(async () => {
      const pending = await Regularization.findOne({ _id: req.params.id, status: 'pending' }).session(session);
      if (!pending) throw regularizationError(409, 'Request not found or already reviewed.');
      const employee = await Employee.findOne({ _id: pending.employee }).session(session).lean();
      const manager = await regularizationManager(employee, session);
      const stage = regularizationStage(pending, manager);
      if (!canReviewRegularization(pending, manager, req.user, stage)) {
        throw regularizationError(403, 'You cannot review this request at its current stage.');
      }
      if (stage === 'hr' && decision === 'approved' && expectedRecord !== null &&
          (!expectedRecord || !mongoose.isValidObjectId(expectedRecord.id) ||
            (expectedRecord.updatedAt !== null && (typeof expectedRecord.updatedAt !== 'string' || !Number.isFinite(Date.parse(expectedRecord.updatedAt)))))) {
        throw regularizationError(400, 'A valid expectedRecord is required for final approval.');
      }
      // Serialize against manager reassignment and all attendance writers.
      const employeeUpdate = await Employee.updateOne(
        { _id: pending.employee, managerId: String(manager.employee) },
        { $inc: { attendanceVersion: 1 } }, { session }
      );
      if (!employeeUpdate.matchedCount) throw regularizationError(409, 'The employee or current manager changed. Refresh and retry.');
      const update = stage === 'manager' && decision === 'approved'
        ? { managerApprovedBy: req.user._id, managerApprovedEmployee: manager.employee, managerApprovedAt: new Date(), managerReviewNote: (note || '').trim() }
        : { status: decision, reviewedBy: req.user._id, reviewedAt: new Date(), reviewNote: (note || '').trim() };
      const filter = { _id: pending._id, status: 'pending',
        managerApprovedBy: pending.managerApprovedBy || null,
        managerApprovedEmployee: pending.managerApprovedEmployee || null,
        managerApprovedAt: pending.managerApprovedAt || null };
      request = await Regularization.findOneAndUpdate(filter, { $set: update }, { new: true, session });
      if (!request) throw regularizationError(409, 'Request has already been reviewed.');
      let before = null;
      let after = null;
      if (stage === 'hr' && decision === 'approved') {
        const currentSchedule = request.schedule;
        let record = await CheckIn.findOne({ employee: request.employee, date: request.date }).session(session);
        const updatedAt = record?.updatedAt ? record.updatedAt.toISOString() : null;
        if ((record && (!expectedRecord || String(record._id) !== expectedRecord.id ||
            (updatedAt ? Date.parse(updatedAt) !== Date.parse(expectedRecord.updatedAt) : expectedRecord.updatedAt !== null))) ||
            (!record && expectedRecord !== null)) {
          const error = new Error('Attendance changed since this request was loaded. Refresh and review it again.');
          error.status = 409;
          throw error;
        }
        if (record) {
          before = { checkInTime: record.checkInTime, checkOutTime: record.checkOutTime, status: record.status, open: record.open };
        } else {
          record = new CheckIn({ employee: request.employee, user: request.user, date: request.date });
        }
        record.timezone = currentSchedule.timezone;
        record.checkInTime = request.checkInTime;
        record.checkOutTime = request.checkOutTime;
        const halfDay = await WorkRequest.findOne({ employee: request.employee, date: request.date, type: { $in: ['hybrid', 'half-day'] }, status: 'approved' }).session(session).lean();
        record.status = isLate(request.checkInTime, scheduleForWorkRequest(currentSchedule, halfDay)) ? 'late' : 'present';
        record.checkoutAssessment = assessCheckout(request.checkOutTime, request.date, currentSchedule, halfDay);
        record.open = false;
        await record.save({ session });
        after = { checkInTime: record.checkInTime, checkOutTime: record.checkOutTime, status: record.status, open: record.open };
      }
      await AuditLog.create([{
        actor: { userId: String(req.user._id), userName: req.user.fullName, userEmail: req.user.email },
        action: 'Attendance Regularization', ipAddress: req.ip || 'Unknown', userAgent: req.get('user-agent'),
        description: `${decision === 'approved' ? 'Approved' : 'Rejected'} ${stage} attendance correction review for ${request.employeeName}`,
        metadata: { requestId: String(request._id), employeeId: String(request.employee), stage, reason: request.reason, note: (note || '').trim(), before, after },
      }], { session });
    });
    res.json({ request });
  } catch (error) {
    respondError(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

router.post('/', async (req, res) => {
  let location;
  let requestId;
  let clientTime;
  const now = new Date();
  const body = req.body || {};
  try {
    if (body.legacyUserId && body.legacyUserId !== String(req.user._id)) {
      return res.status(403).json({ message: 'The offline action belongs to a different account.' });
    }
    if (body.clientTimestamp !== undefined && !legacySyncEnabled(now)) {
      return res.status(410).json({ message: 'Legacy offline sync is closed. Request an attendance correction.' });
    }
    location = validateLocation(body.location);
    requestId = validateRequestId(body.clientRequestId);
    if (body.clientTimestamp !== undefined) clientTime = validateClientTime(body.clientTimestamp, now);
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
      const halfDay = await WorkRequest.findOne({ employee: employee._id, date, type: { $in: ['hybrid', 'half-day'] }, status: 'approved' }).session(session).lean();
      const result = await CheckIn.create([{
        employee: employee._id, user: req.user._id, date, timezone: currentSchedule.timezone,
        status: isLate(checkInTime, scheduleForWorkRequest(currentSchedule, halfDay)) ? 'late' : 'present', checkInTime,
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
    await notifyAttendance(req.user._id, record, 'check-in');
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
  if (req.body?.legacyUserId && req.body.legacyUserId !== String(req.user._id)) {
    return res.status(403).json({ message: 'The offline action belongs to a different account.' });
  }
  if (req.body?.clientTimestamp !== undefined && !legacySyncEnabled(now)) {
    return res.status(410).json({ message: 'Legacy offline sync is closed. Request an attendance correction.' });
  }
  try {
    let requestId;
    try {
      requestId = validateRequestId(req.body?.clientRequestId);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
    if (requestId) {
      const existing = await CheckIn.findOne({ user: req.user._id, checkOutRequestId: requestId }).lean();
      if (existing) return res.json({ message: 'Check-out was already recorded', record: existing });
    }
    session = await mongoose.startSession();
    let record;
    await session.withTransaction(async () => {
      const employee = await employeeFor(req.user, session, true);
      await Employee.updateOne({ _id: employee._id }, { $inc: { attendanceVersion: 1 } }, { session });
      let checkOutTime = now;
      const offline = req.body?.clientTimestamp !== undefined;
      const open = await CheckIn.findOne({ employee: employee._id, open: true }).session(session).lean();
      if (!open) {
        const error = new Error('No open check-in was found.');
        error.status = 409;
        throw error;
      }
      if (offline) {
        try {
          checkOutTime = validateClientTime(req.body.clientTimestamp, now, open?.checkInTime);
        } catch (validationError) {
          validationError.status = 400;
          throw validationError;
        }
      }
      const currentSchedule = await schedule();
      const halfDay = await WorkRequest.findOne({ employee: employee._id, date: open.date, type: { $in: ['hybrid', 'half-day'] }, status: 'approved' }).session(session).lean();
      const effectiveSchedule = scheduleForWorkRequest(currentSchedule, halfDay);
      // Do not compare calendar dates across different schedule timezones.
      const checkoutAssessment = open.timezone === effectiveSchedule.timezone
        ? assessCheckout(checkOutTime, open.date, currentSchedule, halfDay) : null;
      record = await CheckIn.findOneAndUpdate(
        { _id: open._id, employee: employee._id, open: true },
        { $set: { open: false, checkOutTime, checkoutAssessment, ...(offline && { checkOutOffline: true, checkOutRecordedAt: now }), ...(requestId && { checkOutRequestId: requestId }) } },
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
    await notifyAttendance(req.user._id, record, 'check-out');
    res.json({ message: 'Checked out successfully', record });
  } catch (error) {
    respondError(res, error);
  } finally {
    if (session) await session.endSession();
  }
});

module.exports = router;
