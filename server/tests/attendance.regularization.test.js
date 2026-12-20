const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
const Employee = require('../models/Employee');
const User = require('../models/User');
const CheckIn = require('../models/AttendanceCheckIn');
const Regularization = require('../models/AttendanceRegularization');
const WorkRequest = require('../models/AttendanceWorkRequest');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

test('regularizations require the current manager and a distinct HR reviewer', async t => {
  const id = () => new mongoose.Types.ObjectId();
  const employee = { _id: id(), email: 'employee@example.test', firstName: 'Test', lastName: 'Employee', status: 'Active', workArrangement: 'Remote' };
  const manager = { _id: id(), email: 'manager@example.test', status: 'Active' };
  const replacement = { _id: id(), email: 'replacement@example.test', status: 'Active' };
  employee.managerId = String(manager._id);
  const employeeUser = { _id: id(), email: employee.email, role: 'user', status: 'Active' };
  const managerUser = { _id: id(), email: manager.email, role: 'Admin', status: 'Active' };
  const replacementUser = { _id: id(), email: replacement.email, role: 'user', status: 'Active' };
  const hr = { _id: id(), email: 'hr@example.test', role: 'HR', status: 'Active' };
  const admin = { _id: id(), email: 'admin@example.test', role: 'Admin', status: 'Active' };
  const outsider = { _id: id(), email: 'other@example.test', role: 'user', status: 'Active' };
  const employees = [employee, manager, replacement];
  const users = [employeeUser, managerUser, replacementUser, hr, admin, outsider];
  let actor = employeeUser;
  let requests = [];
  let workRequests = [];
  let records = [];
  let logs = [];
  let failAudit = false;
  const eq = (a, b) => String(a || '') === String(b || '');
  const query = value => ({
    limit() { return this; }, select() { return this; }, sort() { return this; }, session() { return this; },
    lean: async () => value,
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  });
  const matches = (item, filter) => Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(part => matches(item, part));
    if (value && value.$regex) return new RegExp(value.$regex, value.$options).test(item[key] || '');
    if (value && value.$in) return value.$in.some(part => eq(item[key], part));
    return eq(item[key], value);
  });
  t.mock.method(auth, 'authMiddleware', (req, res, next) => {
    if (!actor) return res.sendStatus(401);
    req.user = actor; next();
  });
  t.mock.method(Settings, 'findOne', () => query(null));
  const createNotification = t.mock.method(Notification, 'create', async () => { throw new Error('Unexpected attendance notification'); });
  t.mock.method(Employee, 'find', filter => query(employees.filter(item => matches(item, filter))));
  t.mock.method(Employee, 'findOne', filter => query(employees.find(item => matches(item, filter)) || null));
  t.mock.method(User, 'find', filter => query(users.filter(item => matches(item, filter))));
  t.mock.method(Employee, 'updateOne', async filter => ({ matchedCount: employees.some(item => matches(item, filter)) ? 1 : 0 }));
  t.mock.method(WorkRequest, 'find', filter => query(workRequests.filter(item => matches(item, filter))));
  t.mock.method(WorkRequest, 'findOne', filter => query(workRequests.find(item => matches(item, filter)) || null));
  t.mock.method(Regularization, 'create', async data => {
    const request = { ...data, _id: id(), status: 'pending' };
    requests.push(request);
    return request;
  });
  t.mock.method(Regularization, 'find', filter => query(requests.filter(item => matches(item, filter))));
  t.mock.method(Regularization, 'findOne', filter => query(requests.find(item => matches(item, filter)) || null));
  t.mock.method(Regularization, 'findOneAndUpdate', async (filter, update) => {
    const item = requests.find(request => matches(request, filter));
    if (!item) return null;
    Object.assign(item, update.$set);
    return item;
  });
  t.mock.method(CheckIn, 'find', filter => query(records.filter(item => matches(item, filter))));
  t.mock.method(CheckIn, 'findOne', filter => query(records.find(item => matches(item, filter)) || null));
  t.mock.method(CheckIn.prototype, 'save', async function () {
    if (!records.includes(this)) records.push(this);
    return this;
  });
  t.mock.method(AuditLog, 'create', async ([entry]) => {
    if (failAudit) throw new Error('audit unavailable');
    logs.push(entry);
    return [entry];
  });
  t.mock.method(mongoose, 'startSession', async () => ({
    withTransaction: async fn => {
      const oldRequests = requests.map(item => ({ ...item }));
      const oldRecords = records.slice();
      const oldLogs = logs.slice();
      try { await fn(); } catch (error) {
        requests = oldRequests; records = oldRecords; logs = oldLogs;
        throw error;
      }
    },
    endSession: async () => {},
  }));

  const app = express();
  app.use(express.json());
  app.use('/api/attendance', require('../routes/attendance.routes'));
  const server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/attendance`;
  const get = path => fetch(base + path);
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = { checkInTime: '2020-01-05T08:30:00Z', checkOutTime: '2020-01-05T16:30:00Z', reason: 'Correct missed attendance', requestedArrangement: 'On-site' };
  const submit = async () => { const response = await post('/regularizations', payload); assert.equal(response.status, 201); return (await response.json()).request; };
  const review = (request, body) => post(`/regularizations/${request._id}/review`, body);

  actor = null;
  assert.equal((await get('/regularizations/arrangement?date=2020-01-05')).status, 401);
  actor = employeeUser;
  assert.equal((await get('/regularizations/arrangement?date=2020-02-30')).status, 400);
  let arrangement = (await (await get('/regularizations/arrangement?date=2020-01-05')).json()).arrangement;
  assert.equal(arrangement.value, 'Remote');
  assert.equal(arrangement.source, 'current-employee-profile');
  assert.equal(arrangement.uncertain, true);
  assert.equal(arrangement.historicalProfileUnavailable, true);
  workRequests.push({ _id: id(), employee: employee._id, date: '2020-01-05', status: 'approved', type: 'half-day' });
  arrangement = (await (await get('/regularizations/arrangement?date=2020-01-05')).json()).arrangement;
  assert.equal(arrangement.value, 'Hybrid');
  assert.equal(arrangement.source, 'approved-work-request');
  assert.equal(arrangement.uncertain, false);
  workRequests.push({ _id: id(), employee: employee._id, date: '2020-01-05', status: 'approved', type: 'remote' });
  arrangement = (await (await get('/regularizations/arrangement?date=2020-01-05')).json()).arrangement;
  assert.equal(arrangement.source, 'conflicting-work-requests');
  assert.equal(arrangement.value, null);
  assert.equal(arrangement.uncertain, true);
  workRequests.pop();
  const withApprovedWorkRequest = await submit();
  assert.equal(withApprovedWorkRequest.authoritativeArrangement.value, 'Hybrid');
  assert.equal(withApprovedWorkRequest.authoritativeArrangement.source, 'approved-work-request');
  assert.equal(withApprovedWorkRequest.requestedArrangement, 'On-site');
  requests = [];
  workRequests = [];
  assert.equal((await post('/regularizations', { ...payload, requestedArrangement: 'invented' })).status, 400);
  assert.equal((await post('/regularizations', { ...payload, checkInTime: '2020-01-05T22:30:00Z', checkOutTime: '2020-01-05T23:30:00Z' })).status, 400);
  let request = await submit();
  assert.equal(request.requestedArrangement, 'On-site');
  assert.equal(request.authoritativeArrangement.value, 'Remote');
  assert.equal(employee.workArrangement, 'Remote');
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 403);
  actor = hr;
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 403);
  assert.equal((await (await get('/regularizations')).json()).requests.length, 0);
  actor = managerUser;
  let inbox = (await (await get('/regularizations')).json()).requests;
  assert.equal(inbox[0].reviewStage, 'manager');
  assert.equal(inbox[0].canReview, true);
  assert.equal(inbox[0].currentRecord, null);
  assert.equal((await review(request, { decision: 'approved' })).status, 200);
  assert.equal(records.length, 0);
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 403);
  managerUser.attendanceRegularizationReviewer = true;
  assert.equal((await review(request, { decision: 'rejected' })).status, 403);
  managerUser.attendanceRegularizationReviewer = false;
  actor = outsider;
  assert.equal((await (await get('/regularizations')).json()).requests.length, 0);
  assert.equal((await review(request, { decision: 'rejected' })).status, 403);
  outsider.attendanceRegularizationReviewer = true;
  assert.equal((await (await get('/regularizations')).json()).requests[0].canReview, true);
  outsider.attendanceRegularizationReviewer = false;
  assert.equal((await (await get('/regularizations')).json()).requests.length, 0);
  assert.equal((await review(request, { decision: 'rejected' })).status, 403);
  employeeUser.attendanceRegularizationReviewer = true;
  actor = employeeUser;
  assert.equal((await (await get('/regularizations')).json()).requests[0].canReview, false);
  assert.equal((await review(request, { decision: 'rejected' })).status, 403);
  employeeUser.attendanceRegularizationReviewer = false;
  outsider.attendanceRegularizationReviewer = true;
  actor = outsider;
  assert.equal((await review(request, { decision: 'approved' })).status, 400);
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 200);
  outsider.attendanceRegularizationReviewer = false;
  // Continue the existing HR-role coverage with a fresh request.
  actor = employeeUser;
  request = await submit();
  actor = managerUser;
  assert.equal((await review(request, { decision: 'approved' })).status, 200);
  actor = hr;
  inbox = (await (await get('/regularizations')).json()).requests;
  assert.equal(inbox[0].reviewStage, 'hr');
  assert.equal(inbox[0].canReview, true);
  assert.equal((await review(request, { decision: 'approved' })).status, 400);
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 409);
  const firstRecord = records[0];
  assert.equal((await review(request, { decision: 'approved', expectedRecord: { id: String(firstRecord._id), updatedAt: firstRecord.updatedAt?.toISOString() || null } })).status, 200);
  assert.equal(records.length, 1);
  assert.equal(records[0].open, false);
  assert.equal(createNotification.mock.callCount(), 0);
  assert.equal(records[0].status, 'present'); // The chosen date is a Sunday.
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 409);
  assert.equal(logs.length, 4);

  // Legacy pending requests have no manager approval, including for Admin/HR actors.
  actor = employeeUser;
  request = await submit();
  actor = admin;
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 403);
  actor = managerUser;
  assert.equal((await review(request, { decision: 'approved' })).status, 200);
  employee.managerId = String(replacement._id);
  actor = hr;
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 403);
  actor = managerUser;
  assert.equal((await review(request, { decision: 'rejected' })).status, 403);
  actor = replacementUser;
  inbox = (await (await get('/regularizations')).json()).requests;
  assert.equal(inbox.find(item => item._id === request._id).reviewStage, 'manager');
  assert.equal((await review(request, { decision: 'approved' })).status, 200);
  actor = hr;
  assert.equal((await review(request, { decision: 'approved', expectedRecord: null })).status, 409);
  let current = records[0];
  current.updatedAt = new Date('2020-01-06T00:00:00Z');
  assert.equal((await review(request, { decision: 'approved', expectedRecord: { id: String(current._id), updatedAt: '2020-01-05T00:00:00Z' } })).status, 409);
  assert.equal((await review(request, { decision: 'approved', expectedRecord: { id: String(id()), updatedAt: current.updatedAt.toISOString() } })).status, 409);
  assert.equal((await review(request, { decision: 'approved', expectedRecord: { id: String(current._id), updatedAt: current.updatedAt.toISOString() } })).status, 200);

  actor = employeeUser;
  request = await submit();
  actor = replacementUser;
  assert.equal((await review(request, { decision: 'rejected', note: 'Not supported' })).status, 200);
  assert.equal((await (await get('/regularizations')).json()).requests.length, 0);
  actor = employeeUser;
  request = await submit();
  actor = replacementUser;
  assert.equal((await review(request, { decision: 'approved' })).status, 200);
  actor = hr;
  assert.equal((await review(request, { decision: 'rejected' })).status, 200);
  assert.equal(requests.find(item => eq(item._id, request._id)).status, 'rejected');

  actor = employeeUser;
  request = await submit();
  actor = replacementUser;
  employee.managerId = String(employee._id);
  assert.equal((await review(request, { decision: 'approved' })).status, 403);
  employee.managerId = 'invalid';
  assert.equal((await review(request, { decision: 'approved' })).status, 403);
  employee.managerId = String(replacement._id);
  replacementUser.status = 'Inactive';
  assert.equal((await review(request, { decision: 'approved' })).status, 403);
  replacementUser.status = 'Active';
  users.push({ _id: id(), email: replacement.email.toUpperCase(), status: 'Active' });
  assert.equal((await review(request, { decision: 'approved' })).status, 403);
  users.pop();
  failAudit = true;
  assert.equal((await review(request, { decision: 'approved' })).status, 500);
  failAudit = false;
  assert.equal(requests.find(item => eq(item._id, request._id)).managerApprovedBy, undefined);
  assert.equal((await review(request, { decision: 'approved' })).status, 200);
  actor = employeeUser;
  inbox = (await (await get('/regularizations')).json()).requests;
  assert.equal(inbox.find(item => item._id === request._id).canReview, false);
  assert.equal(inbox.find(item => item._id === request._id).reviewStage, 'hr');
  actor = outsider;
  assert.equal((await (await get('/regularizations')).json()).requests.length, 0);

  // Competing final approvals can produce only one successful transition.
  actor = hr;
  current = records[0];
  const expectedRecord = { id: String(current._id), updatedAt: current.updatedAt.toISOString() };
  const outcomes = await Promise.all([
    review(request, { decision: 'approved', expectedRecord }),
    review(request, { decision: 'approved', expectedRecord }),
  ]);
  assert.deepEqual(outcomes.map(response => response.status).sort(), [200, 409]);
  assert.equal(createNotification.mock.callCount(), 0);
});
