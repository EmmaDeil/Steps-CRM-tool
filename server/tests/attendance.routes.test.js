const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
const Employee = require('../models/Employee');
const CheckIn = require('../models/AttendanceCheckIn');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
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
  t.mock.method(CheckIn, 'create', async ([record]) => {
    if (checkIn) {
      const error = new Error('duplicate');
      error.code = 11000;
      throw error;
    }
    checkIn = { ...record, _id: new mongoose.Types.ObjectId(), open: true };
    return [checkIn];
  });
  t.mock.method(CheckIn, 'findOneAndUpdate', async () => {
    if (!checkIn?.open) return null;
    checkIn.open = false;
    checkIn.checkOutTime = new Date();
    return checkIn;
  });
  t.mock.method(AuditLog, 'create', async ([log]) => { logs.push(log); return [log]; });
  t.mock.method(CheckIn, 'findOne', () => {
    const query = { session: () => query, lean: async () => (checkIn?.open ? checkIn : null) };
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
  const hoursAgo = hours => new Date(Date.now() - hours * 3600000).toISOString();
  assert.equal((await post('', { clientTimestamp: new Date(Date.now() + 3600000).toISOString() })).status, 400);
  assert.equal((await post('', { clientTimestamp: hoursAgo(25) })).status, 400);
  assert.equal((await post('', { clientTimestamp: 'not a date' })).status, 400);
  assert.equal((await post('', { clientRequestId: 'bad id!' })).status, 400);
  assert.equal((await post('/checkout', { clientTimestamp: hoursAgo(2) })).status, 400);
  checkIn.date = '2020-01-01';
  assert.equal((await post('/checkout', {})).status, 200);
  assert.equal(logs[1].action, 'Attendance Check-out');
  assert.equal((await post('/checkout', {})).status, 409);
});
