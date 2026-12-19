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
const auth = require('../middleware/auth');

test('self check-in records location, enforces an open shift and allows overnight checkout', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'employee@example.test', fullName: 'Test Employee', role: 'user' };
  const employee = { _id: new mongoose.Types.ObjectId(), firstName: 'Test', lastName: 'Employee', email: user.email, status: 'Active' };
  let checkIn;
  const logs = [];

  t.mock.method(auth, 'authMiddleware', (req, res, next) => {
    if (!req.get('authorization')) return res.status(401).json({ message: 'Authentication required' });
    req.user = user;
    next();
  });
  t.mock.method(mongoose, 'startSession', async () => ({
    withTransaction: async (fn) => fn(),
    endSession: async () => {},
  }));
  t.mock.method(Employee, 'find', () => {
    const query = {
      limit: () => query,
      session: () => query,
      then: (resolve, reject) => Promise.resolve([employee]).then(resolve, reject),
    };
    return query;
  });
  t.mock.method(Employee, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(Settings, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(WorkRequest, 'findOne', () => {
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
    checkIn.open = false;
    checkIn.checkOutTime = new Date();
    checkIn.checkOutRequestId = update.$set.checkOutRequestId;
    return checkIn;
  });
  t.mock.method(AuditLog, 'create', async ([log]) => { logs.push(log); return [log]; });
  t.mock.method(CheckIn, 'findOne', (filter) => {
    const query = { session: () => query, lean: async () => (
      filter.checkOutRequestId
        ? (checkIn?.checkOutRequestId === filter.checkOutRequestId ? checkIn : null)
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
  const response = await post('', { name: 'Another employee', location: { status: 'unavailable' } });
  assert.equal(response.status, 201);
  assert.equal(String((await response.json()).record.employee), String(employee._id));
  assert.deepEqual(logs[0].attendanceLocation, { status: 'unavailable' });
  assert.equal(logs[0].metadata.employeeId, String(employee._id));
  assert.equal((await post('', {})).status, 409);
  assert.equal((await post('', { clientTimestamp: new Date().toISOString() })).status, 410);
  assert.equal((await post('', { legacyUserId: String(user._id) })).status, 410);
  assert.equal((await post('', { clientRequestId: 'bad id!' })).status, 400);
  assert.equal((await post('/checkout', { clientTimestamp: new Date().toISOString() })).status, 410);
  checkIn.date = '2020-01-01';
  assert.equal((await post('/checkout', { clientRequestId: 'checkout-123' })).status, 200);
  assert.equal(logs[1].action, 'Attendance Check-out');
  assert.equal((await post('/checkout', { clientRequestId: 'checkout-123' })).status, 200);
  assert.equal(logs.length, 2);
  assert.equal((await post('/checkout', {})).status, 409);

});
