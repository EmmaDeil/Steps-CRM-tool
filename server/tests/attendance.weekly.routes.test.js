const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
const Employee = require('../models/Employee');
const CheckIn = require('../models/AttendanceCheckIn');
const LeaveRequest = require('../models/LeaveRequest');
const WorkRequest = require('../models/AttendanceWorkRequest');
const Settings = require('../models/SystemSettings');
const auth = require('../middleware/auth');
const { DEFAULT_SCHEDULE, localTime, weekDates } = require('../utils/attendance');

test('attendance response provides the authenticated employee a complete current week', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'employee@example.test', role: 'user' };
  const employee = { _id: new mongoose.Types.ObjectId(), firstName: 'Test', lastName: 'Employee', email: user.email, employeeId: 'E1', status: 'Active', startDate: new Date('2020-01-01T00:00:00Z') };
  const today = localTime(new Date(), DEFAULT_SCHEDULE.timezone).date;
  t.mock.method(auth, 'authMiddleware', (req, res, next) => {
    if (!req.get('authorization')) return res.sendStatus(401);
    req.user = user;
    next();
  });
  t.mock.method(Settings, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(Employee, 'find', (filter) => {
    const employees = filter.email ? [employee] : [];
    const query = { limit: () => query, lean: async () => employees, then: (resolve, reject) => Promise.resolve(employees).then(resolve, reject) };
    return query;
  });
  t.mock.method(CheckIn, 'find', (filter) => {
    if (filter.employee) assert.equal(String(filter.employee), String(employee._id));
    const query = { sort: () => query, limit: () => query, lean: async () => [
      { date: today, status: 'present', checkInTime: new Date(), checkOutTime: null },
    ] };
    return query;
  });
  t.mock.method(CheckIn, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(LeaveRequest, 'find', (filter) => {
    if (filter.$or) assert.equal(String(filter.$or[0].attendanceEmployee), String(employee._id));
    return { lean: async () => [] };
  });
  t.mock.method(WorkRequest, 'find', (filter) => {
    if (filter.employee) assert.equal(String(filter.employee), String(employee._id));
    return { lean: async () => [{ employee: employee._id, date: today, status: 'approved', type: 'work-from-home' }] };
  });
  const app = express();
  app.use('/attendance', require('../routes/attendance.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/attendance`;
  assert.equal((await fetch(url)).status, 401);
  const response = await fetch(url, { headers: { Authorization: 'Bearer test' } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.week.map(day => day.date), weekDates(today));
  const current = body.week.find(day => day.date === today);
  assert.equal(current.status, 'present');
  assert.equal(current.workFromHome, true);
  assert.ok(current.checkInTime);
});
