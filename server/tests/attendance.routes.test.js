const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.ATTENDANCE_LEGACY_SYNC_UNTIL = '2999-01-01T00:00:00Z';
const Employee = require('../models/Employee');
const CheckIn = require('../models/AttendanceCheckIn');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
const WorkRequest = require('../models/AttendanceWorkRequest');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');
const { localTime } = require('../utils/attendance');

test('self check-in records location, enforces an open shift and allows overnight checkout', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'employee@example.test', fullName: 'Test Employee', role: 'user' };
  const employee = { _id: new mongoose.Types.ObjectId(), firstName: 'Test', lastName: 'Employee', email: user.email, status: 'Active' };
  let checkIn;
  const logs = [];
  const notifications = [];
  let committed = false;
  let failCommit = false;
  let failNotification = false;
  let retryTransaction = true;

  t.mock.method(auth, 'authMiddleware', (req, res, next) => {
    if (!req.get('authorization')) return res.status(401).json({ message: 'Authentication required' });
    req.user = user;
    next();
  });
  t.mock.method(mongoose, 'startSession', async () => ({
    withTransaction: async (fn) => {
      committed = false;
      const previous = checkIn && { ...checkIn };
      const logCount = logs.length;
      try {
        await fn();
        if (retryTransaction) {
          retryTransaction = false;
          checkIn = previous;
          logs.length = logCount;
          await fn();
        }
        if (failCommit) throw new Error('commit failed');
        committed = true;
      } catch (error) {
        checkIn = previous;
        logs.length = logCount;
        throw error;
      }
    },
    endSession: async () => {},
  }));
  const createNotification = t.mock.method(Notification, 'create', async notification => {
    assert.equal(committed, true, 'notification must be created after commit');
    notifications.push(notification);
    if (failNotification) throw new Error('notification unavailable');
    return notification;
  });
  t.mock.method(Employee, 'find', () => {
    const query = {
      limit: () => query,
      session: () => query,
      then: (resolve, reject) => Promise.resolve([employee]).then(resolve, reject),
    };
    return query;
  });
  t.mock.method(Employee, 'updateOne', async () => ({ modifiedCount: 1 }));
  const findSettings = t.mock.method(Settings, 'findOne', () => ({ lean: async () => null }));
  const findWorkRequest = t.mock.method(WorkRequest, 'findOne', () => {
    const query = { session: () => query, lean: async () => null };
    return query;
  });
  t.mock.method(CheckIn, 'create', async ([record]) => {
    if (checkIn) {
      const error = new Error('duplicate');
      error.code = 11000;
      throw error;
    }
    checkIn = { ...record, _id: new mongoose.Types.ObjectId(), open: true };
    return [checkIn];
  });
  t.mock.method(CheckIn, 'findOneAndUpdate', async (filter, update) => {
    if (!checkIn?.open) return null;
    Object.assign(checkIn, update.$set);
    return checkIn;
  });
  t.mock.method(AuditLog, 'create', async ([log]) => { logs.push(log); return [log]; });
  t.mock.method(CheckIn, 'findOne', (filter) => {
    const query = { session: () => query, lean: async () => (
      filter.checkOutRequestId
        ? (checkIn?.checkOutRequestId === filter.checkOutRequestId ? checkIn : null)
        : filter.clientRequestId
          ? (checkIn?.clientRequestId === filter.clientRequestId ? checkIn : null)
          : (checkIn?.open ? checkIn : null)
    ) };
    return query;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/attendance', require('../routes/attendance.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/attendance`;
  const post = (path, body, authenticated = true) => fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(authenticated ? { Authorization: 'Bearer test' } : {}) },
    body: JSON.stringify(body),
  });

  assert.equal((await post('', {}, false)).status, 401);
  assert.equal((await post('', { location: { status: 'available', latitude: 91, longitude: 0, accuracy: 1 } })).status, 400);
  const response = await post('', { name: 'Another employee', clientRequestId: 'checkin-123', location: { status: 'available', latitude: 12, longitude: 34, accuracy: 10 } });
  assert.equal(response.status, 201);
  assert.equal(String((await response.json()).record.employee), String(employee._id));
  assert.deepEqual(logs[0].attendanceLocation, { status: 'available', latitude: 12, longitude: 34, accuracy: 10 });
  assert.equal(logs[0].metadata.employeeId, String(employee._id));
  assert.deepEqual(notifications[0], {
    title: 'Welcome', message: `Your check-in was recorded at ${checkIn.checkInTime.toISOString()}.`,
    type: 'success', category: 'attendance', source: 'attendance',
    sourceKey: `attendance:${checkIn._id}:check-in`, targetUser: user._id,
  });
  assert.equal((await post('', { clientRequestId: 'checkin-123' })).status, 200);
  assert.equal(createNotification.mock.callCount(), 1);
  assert.equal((await post('', {})).status, 409);
  const hoursAgo = hours => new Date(Date.now() - hours * 3600000).toISOString();
  assert.equal((await post('', { clientTimestamp: new Date(Date.now() + 3600000).toISOString() })).status, 400);
  assert.equal((await post('', { clientTimestamp: hoursAgo(25) })).status, 400);
  assert.equal((await post('', { clientTimestamp: 'not a date' })).status, 400);
  assert.equal((await post('', { clientRequestId: 'bad id!' })).status, 400);
  assert.equal((await post('/checkout', { clientTimestamp: hoursAgo(2) })).status, 400);
  checkIn.date = '2020-01-01';
  retryTransaction = true;
  assert.equal((await post('/checkout', { clientRequestId: 'checkout-123' })).status, 200);
  assert.equal(logs[1].action, 'Attendance Check-out');
  assert.deepEqual(notifications[1], {
    title: 'Goodbye', message: `Your check-out was recorded at ${checkIn.checkOutTime.toISOString()}.`,
    type: 'success', category: 'attendance', source: 'attendance',
    sourceKey: `attendance:${checkIn._id}:check-out`, targetUser: user._id,
  });
  assert.equal((await post('/checkout', { clientRequestId: 'checkout-123' })).status, 200);
  assert.equal(logs.length, 2);
  assert.equal((await post('/checkout', {})).status, 409);
  assert.equal(createNotification.mock.callCount(), 2);

  const currentSchedule = { startTime: '00:00', endTime: '23:00', timezone: 'Africa/Lagos', graceMinutes: 0, workdays: [0, 1, 2, 3, 4, 5, 6] };
  const claimed = Array.from({ length: 23 }, (_, index) => new Date(Date.now() - (index + 1) * 3600000))
    .find(time => {
      const seconds = localTime(time, currentSchedule.timezone).seconds;
      return seconds >= 6 * 3600 && seconds < 18 * 3600;
    });
  assert.ok(claimed);
  findSettings.mock.mockImplementation(() => ({ lean: async () => ({ attendanceSchedule: currentSchedule }) }));
  findWorkRequest.mock.mockImplementation(() => {
    const query = { session: () => query, lean: async () => ({ type: 'half-day', status: 'approved', startTime: '18:30', endTime: '19:00', timezone: currentSchedule.timezone, graceMinutes: 0 }) };
    return query;
  });
  checkIn = null;
  assert.equal((await post('', { clientTimestamp: claimed.toISOString(), clientRequestId: 'offline-in-123' })).status, 201);
  assert.equal(checkIn.status, 'present');
  assert.equal(notifications[2].message, `Your check-in was recorded at ${claimed.toISOString()}.`);
  assert.equal(notifications[2].sourceKey, `attendance:${checkIn._id}:check-in`);
  assert.equal((await post('', { clientTimestamp: claimed.toISOString(), clientRequestId: 'offline-in-123' })).status, 200);
  const offlineOut = new Date(claimed.getTime() + 1000).toISOString();
  assert.equal((await post('/checkout', { clientTimestamp: offlineOut, clientRequestId: 'offline-out-123' })).status, 200);
  assert.deepEqual(checkIn.checkoutAssessment, { early: true, scheduledEndTime: '19:00', timezone: 'Africa/Lagos' });
  assert.equal(notifications[3].message, `Your check-out was recorded at ${offlineOut}.`);
  assert.equal(notifications[3].sourceKey, `attendance:${checkIn._id}:check-out`);
  assert.equal((await post('/checkout', { clientTimestamp: offlineOut, clientRequestId: 'offline-out-123' })).status, 200);
  assert.equal(createNotification.mock.callCount(), 4);
  assert.ok(notifications.every(item => item.targetUser === user._id && !JSON.stringify(item).includes('latitude')));

  // Aborted transactions cannot notify, even if the callback already wrote the event.
  checkIn = null;
  failCommit = true;
  assert.equal((await post('', { clientRequestId: 'aborted-in' })).status, 500);
  assert.equal(createNotification.mock.callCount(), 4);
  failCommit = false;
  failNotification = true;
  assert.equal((await post('', { clientRequestId: 'failure-in' })).status, 201);
  assert.equal((await post('', { clientRequestId: 'failure-in' })).status, 200);
  assert.equal(createNotification.mock.callCount(), 5);
  failCommit = true;
  assert.equal((await post('/checkout', { clientRequestId: 'aborted-out' })).status, 500);
  assert.equal(checkIn.open, true);
  assert.equal(createNotification.mock.callCount(), 5);
  failCommit = false;
  assert.equal((await post('/checkout', { clientRequestId: 'failure-out' })).status, 200);
  assert.equal((await post('/checkout', { clientRequestId: 'failure-out' })).status, 200);
  assert.equal(createNotification.mock.callCount(), 6);
});
