const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
const Employee = require('../models/Employee');
const User = require('../models/User');
const CheckIn = require('../models/AttendanceCheckIn');
const WorkRequest = require('../models/AttendanceWorkRequest');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
const LeaveRequest = require('../models/LeaveRequest');
const auth = require('../middleware/auth');

test('work requests require a valid manager and only that manager can review them', async (t) => {
  const employee = { _id: new mongoose.Types.ObjectId(), email: 'employee@example.test', firstName: 'Test', lastName: 'Employee', status: 'Active' };
  const manager = { _id: new mongoose.Types.ObjectId(), email: 'manager@example.test', firstName: 'Test', lastName: 'Manager', status: 'Active' };
  const other = { _id: new mongoose.Types.ObjectId(), email: 'other@example.test', firstName: 'Other', lastName: 'Employee', status: 'Active' };
  employee.managerId = String(manager._id);
  const employeeUser = { _id: new mongoose.Types.ObjectId(), email: employee.email, role: 'user' };
  const managerUser = { _id: new mongoose.Types.ObjectId(), email: manager.email, role: 'user' };
  const otherUser = { _id: new mongoose.Types.ObjectId(), email: other.email, role: 'user' };
  let actor = employeeUser;
  let request;
  let managerHasAccount = true;
  let audit;
  const record = {
    _id: new mongoose.Types.ObjectId(),
    checkInTime: new Date('2026-12-18T12:15:00Z'), status: 'late',
    save: async () => record,
  };
  const query = (value) => ({
    limit() { return this; },
    select() { return this; },
    sort() { return this; },
    session() { return this; },
    lean: async () => value,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  });
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = actor; next(); });
  t.mock.method(Settings, 'findOne', () => query(null));
  const findEmployees = t.mock.method(Employee, 'find', (filter) => {
    if (filter.email) {
      const regex = new RegExp(filter.email.$regex, filter.email.$options);
      return query([employee, manager, other].filter(item => regex.test(item.email)));
    }
    return query([employee, manager, other].filter(item => item.managerId === filter.managerId));
  });
  t.mock.method(Employee, 'findOne', () => query(manager));
  t.mock.method(User, 'findOne', () => query(managerHasAccount ? { _id: managerUser._id } : null));
  t.mock.method(Employee, 'updateOne', async (filter) => ({
    matchedCount: String(filter._id) === String(employee._id) && filter.managerId === employee.managerId ? 1 : 0,
  }));
  t.mock.method(mongoose, 'startSession', async () => ({
    withTransaction: async (fn) => {
      const before = request && { ...request };
      try { await fn(); } catch (error) {
        if (before) Object.assign(request, before);
        throw error;
      }
    },
    endSession: async () => {},
  }));
  t.mock.method(WorkRequest, 'create', async (data) => {
    if (request?.active && request.date === data.date && request.type === data.type) {
      const error = new Error('duplicate');
      error.code = 11000;
      throw error;
    }
    request = { ...data, _id: new mongoose.Types.ObjectId(), status: 'pending', active: true };
    return request;
  });
  const findWorkRequests = t.mock.method(WorkRequest, 'find', (filter) => {
    const matches = request && (filter.user
      ? String(filter.user) === String(request.user)
      : filter.employee.$in.some(id => String(id) === String(request.employee)) && request.status === filter.status);
    return query(matches ? [request] : []);
  });
  t.mock.method(WorkRequest, 'findOne', (filter) => query(
    request && String(filter._id) === String(request._id) && request.status === filter.status ? request : null
  ));
  t.mock.method(WorkRequest, 'findOneAndUpdate', async (filter, update) => {
    if (!request || String(filter._id) !== String(request._id) || request.status !== filter.status) return null;
    Object.assign(request, update.$set);
    return request;
  });
  const findCheckIn = t.mock.method(CheckIn, 'findOne', () => query(record));
  t.mock.method(AuditLog, 'create', async ([entry]) => { audit = entry; return [entry]; });

  const app = express();
  app.use(express.json());
  app.use('/api/attendance', require('../routes/attendance.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/attendance/work-requests`;
  const post = (path, body) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const payload = { type: 'half-day', date: '2026-12-18', startTime: '13:00', endTime: '17:00', reason: 'Appointment', description: 'Personal appointment in the morning' };
  assert.equal((await post('', { ...payload, reason: '  ' })).status, 400);
  assert.equal((await post('', { ...payload, description: '' })).status, 400);
  assert.equal((await post('', { ...payload, date: '2026-02-30' })).status, 400);
  assert.equal((await post('', { ...payload, startTime: '17:00', endTime: '13:00' })).status, 400);
  assert.equal((await post('', { ...payload, startTime: '23:50', endTime: '23:59' })).status, 400);
  employee.managerId = '';
  assert.equal((await post('', payload)).status, 409);
  employee.managerId = String(manager._id);
  managerHasAccount = false;
  assert.equal((await post('', payload)).status, 409);
  managerHasAccount = true;
  assert.equal((await post('', payload)).status, 201);
  const employeeInbox = await (await fetch(base)).json();
  assert.equal(employeeInbox.own[0].reason, payload.reason);
  assert.equal(employeeInbox.own[0].description, payload.description);
  assert.equal(employeeInbox.pending.length, 0);
  assert.equal((await post('', payload)).status, 409);
  assert.equal((await post(`/${request._id}/review`, { decision: 'approved' })).status, 403);
  actor = otherUser;
  assert.equal((await post(`/${request._id}/review`, { decision: 'approved' })).status, 403);
  assert.equal(request.status, 'pending');
  actor = managerUser;
  const managerInbox = await (await fetch(base)).json();
  assert.equal(managerInbox.pending.length, 1);
  assert.equal(managerInbox.timezone, 'Africa/Lagos');
  assert.equal(managerInbox.canRequest, true);
  assert.match(managerInbox.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(managerInbox.pending[0].reason, payload.reason);
  assert.equal(managerInbox.pending[0].description, payload.description);
  assert.equal((await post(`/${request._id}/review`, { decision: 'approved' })).status, 200);
  assert.equal(request.status, 'approved');
  assert.equal(record.status, 'present');
  assert.equal(audit.action, 'Attendance Work Request');
  assert.deepEqual(audit.metadata.attendanceChange, { checkInId: String(record._id), previousStatus: 'late', status: 'present' });
  assert.equal((await post(`/${request._id}/review`, { decision: 'approved' })).status, 409);

  actor = employeeUser;
  const remote = { type: 'work-from-home', date: payload.date };
  assert.equal((await post('', remote)).status, 201);
  employee.managerId = String(other._id);
  actor = managerUser;
  assert.equal((await post(`/${request._id}/review`, { decision: 'approved' })).status, 403);
  actor = otherUser;
  assert.equal((await post(`/${request._id}/review`, { decision: 'rejected' })).status, 200);
  assert.equal(request.active, false);
  assert.equal(record.status, 'present');
  employee.managerId = String(manager._id);
  actor = employeeUser;
  assert.equal((await post('', remote)).status, 201);
  actor = managerUser;
  assert.equal((await post(`/${request._id}/review`, { decision: 'approved' })).status, 200);
  assert.equal(request.status, 'approved');
  assert.equal(record.status, 'present');

  actor = { ...managerUser, role: 'Admin' };
  request.date = require('../utils/attendance').localTime(new Date(), 'Africa/Lagos').date;
  findEmployees.mock.mockImplementation(filter => query(filter.email ? [manager] : [employee]));
  findWorkRequests.mock.mockImplementation(() => query([request]));
  findCheckIn.mock.mockImplementation(() => query(null));
  t.mock.method(CheckIn, 'find', () => query([]));
  t.mock.method(LeaveRequest, 'find', () => query([]));
  const teamResponse = await fetch(base.replace('/work-requests', ''));
  assert.equal(teamResponse.status, 200);
  const team = (await teamResponse.json()).team;
  assert.equal(team[0].workFromHome, true);
  assert.notEqual(team[0].status, 'present');
});
