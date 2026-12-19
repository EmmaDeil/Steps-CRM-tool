const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
delete process.env.ATTENDANCE_LEGACY_SYNC_UNTIL;
const Employee = require('../models/Employee');
const CheckIn = require('../models/AttendanceCheckIn');
const Regularization = require('../models/AttendanceRegularization');
const AuditLog = require('../models/AuditLog');
const Settings = require('../models/SystemSettings');
const WorkRequest = require('../models/AttendanceWorkRequest');
const LeaveRequest = require('../models/LeaveRequest');
const auth = require('../middleware/auth');
const { DEFAULT_SCHEDULE, localTime, weekDates } = require('../utils/attendance');

test('employees request corrections and only admins can review them', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'employee@example.test', fullName: 'Test Employee', role: 'user' };
  const employee = { _id: new mongoose.Types.ObjectId(), firstName: 'Test', lastName: 'Employee', status: 'Active' };
  let request;
  let savedRecord;
  let listFilter;
  let listRecords = [];
  const logs = [];
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = user; next(); });
  t.mock.method(mongoose, 'startSession', async () => ({
    withTransaction: async (fn) => {
      const before = request && { ...request };
      try {
        await fn();
      } catch (error) {
        if (before) Object.assign(request, before);
        throw error;
      }
    },
    endSession: async () => {},
  }));
  t.mock.method(Employee, 'find', () => {
    const query = { limit: () => query, then: (resolve, reject) => Promise.resolve([employee]).then(resolve, reject) };
    return query;
  });
  t.mock.method(Employee, 'updateOne', async () => ({ matchedCount: 1 }));
  t.mock.method(Settings, 'findOne', () => ({ lean: async () => null }));
  const findWorkRequest = t.mock.method(WorkRequest, 'findOne', () => {
    const query = { session: () => query, lean: async () => null };
    return query;
  });
  t.mock.method(Regularization, 'create', async (data) => {
    request = { ...data, _id: new mongoose.Types.ObjectId(), status: 'pending' };
    return request;
  });
  t.mock.method(Regularization, 'find', (filter) => {
    listFilter = filter;
    const query = { sort: () => query, limit: () => query, lean: async () => request ? [request] : [] };
    return query;
  });
  t.mock.method(CheckIn, 'find', () => {
    const query = { select: () => query, sort: () => query, limit: () => query, lean: async () => listRecords };
    return query;
  });
  t.mock.method(LeaveRequest, 'find', () => ({ lean: async () => [] }));
  t.mock.method(WorkRequest, 'find', () => ({ lean: async () => [] }));
  t.mock.method(Regularization, 'findOneAndUpdate', async (filter, update) => {
    if (!request || String(request._id) !== filter._id || request.status !== filter.status) return null;
    Object.assign(request, update.$set);
    return request;
  });
  const findRecord = t.mock.method(CheckIn, 'findOne', () => ({ session: async () => null }));
  t.mock.method(CheckIn.prototype, 'save', async function () { savedRecord = this; return this; });
  t.mock.method(AuditLog, 'create', async ([log]) => { logs.push(log); return [log]; });

  const app = express();
  app.use(express.json());
  app.use('/api/attendance', require('../routes/attendance.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/attendance`;
  const post = (path, body) => fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  assert.equal((await post('', { clientTimestamp: new Date().toISOString() })).status, 410);
  assert.equal((await post('/checkout', { clientTimestamp: new Date().toISOString() })).status, 410);
  assert.equal((await post('/regularizations', { reason: 'short' })).status, 400);
  const payload = {
    checkInTime: '2026-01-05T08:30:00.000Z',
    checkOutTime: '2026-01-05T16:30:00.000Z',
    reason: 'Network was unavailable',
  };
  const response = await post('/regularizations', payload);
  assert.equal(response.status, 201);
  assert.equal(String(request.employee), String(employee._id));
  assert.equal(request.date, '2026-01-05');
  await fetch(`${base}/regularizations`);
  assert.equal(String(listFilter.user), String(user._id));
  const review = `/regularizations/${request._id}/review`;
  assert.equal((await post(review, { decision: 'approved', expectedRecord: null })).status, 403);
  assert.equal(request.status, 'pending');
  user.role = 'Admin';
  const pendingList = await (await fetch(`${base}/regularizations`)).json();
  assert.equal(listFilter.status, 'pending');
  assert.equal(pendingList.requests[0].currentRecord, null);
  assert.equal((await post(review, { decision: 'approved', expectedRecord: null })).status, 200);
  assert.equal(request.status, 'approved');
  assert.equal(savedRecord.open, false);
  assert.equal(savedRecord.status, 'late');
  assert.equal(savedRecord.checkInTime.toISOString(), payload.checkInTime);
  assert.equal(logs[0].action, 'Attendance Regularization');
  assert.equal((await post(review, { decision: 'approved', expectedRecord: null })).status, 409);

  await post('/regularizations', payload);
  const rejectedId = request._id;
  assert.equal((await post(`/regularizations/${rejectedId}/review`, { decision: 'rejected' })).status, 200);
  assert.equal(request.status, 'rejected');
  assert.equal(logs[1].metadata.after, null);

  await post('/regularizations', payload);
  const existing = new CheckIn({
    employee: employee._id, user: user._id, date: request.date, timezone: request.schedule.timezone,
    status: 'present', checkInTime: new Date('2026-01-05T07:00:00Z'), open: true,
    updatedAt: new Date('2026-01-05T08:00:00Z'),
  });
  findRecord.mock.mockImplementation(() => ({ session: async () => existing }));
  listRecords = [existing.toObject()];
  const withRecord = await (await fetch(`${base}/regularizations`)).json();
  assert.equal(withRecord.requests[0].currentRecord._id, String(existing._id));
  const existingReview = `/regularizations/${request._id}/review`;
  assert.equal((await post(existingReview, { decision: 'approved', expectedRecord: null })).status, 409);
  assert.equal(request.status, 'pending');
  assert.equal((await post(existingReview, {
    decision: 'approved', expectedRecord: { id: String(existing._id), updatedAt: existing.updatedAt.toISOString() },
  })).status, 200);
  assert.equal(logs[2].metadata.before.open, true);
  assert.equal(logs[2].metadata.after.open, false);

  await post('/regularizations', payload);
  findRecord.mock.mockImplementation(() => ({ session: async () => null }));
  findWorkRequest.mock.mockImplementation(() => {
    const query = { session: () => query, lean: async () => ({ type: 'half-day', status: 'approved', startTime: '13:00', timezone: 'Africa/Lagos', graceMinutes: 20 }) };
    return query;
  });
  assert.equal((await post(`/regularizations/${request._id}/review`, { decision: 'approved', expectedRecord: null })).status, 200);
  assert.equal(savedRecord.status, 'present');

  const end = new Date(Date.now() - 1000);
  const start = new Date(end.getTime() - 1000);
  const date = localTime(start, DEFAULT_SCHEDULE.timezone).date;
  assert.ok(weekDates(localTime(new Date(), DEFAULT_SCHEDULE.timezone).date).includes(date));
  user.role = 'user';
  assert.equal((await post('/regularizations', { checkInTime: start.toISOString(), checkOutTime: end.toISOString(), reason: 'Correct missed check-in' })).status, 201);
  user.role = 'Admin';
  assert.equal((await post(`/regularizations/${request._id}/review`, { decision: 'approved', expectedRecord: null })).status, 200);
  listRecords = [savedRecord.toObject()];
  findRecord.mock.mockImplementation(() => ({ lean: async () => null }));
  user.role = 'user';
  const week = (await (await fetch(base)).json()).week;
  const day = week.find(item => item.date === date);
  assert.equal(day.status, savedRecord.status);
  assert.equal(day.checkInTime, start.toISOString());
  assert.equal(day.checkOutTime, end.toISOString());
});
