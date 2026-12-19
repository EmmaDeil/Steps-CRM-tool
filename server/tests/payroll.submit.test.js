const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.EMAIL_HOST = 'localhost';
process.env.EMAIL_PORT = '25';
process.env.EMAIL_USER = 'test';
process.env.EMAIL_PASSWORD = 'test';
process.env.FRONTEND_URL = 'http://localhost';
const auth = require('../middleware/auth');
const Employee = require('../models/Employee');
const PayrollRun = require('../models/PayrollRun');
const Settings = require('../models/SystemSettings');

test('submission cannot overwrite an existing paid payroll snapshot', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), role: 'user' };
  const employeeId = new mongoose.Types.ObjectId();
  const paidRunId = new mongoose.Types.ObjectId();
  let updateFilter;
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = user; next(); });
  t.mock.method(Employee, 'findById', () => ({ lean: async () => ({ _id: employeeId, firstName: 'Test', lastName: 'Employee', salary: 100 }) }));
  t.mock.method(Settings, 'findOne', () => ({ lean: async () => ({ currency: 'NGN' }) }));
  t.mock.method(PayrollRun, 'findOne', async () => null);
  t.mock.method(PayrollRun, 'findOneAndUpdate', async (filter) => { updateFilter = filter; return null; });
  const removeDrafts = t.mock.method(PayrollRun, 'deleteMany', async () => { throw new Error('must not delete drafts'); });
  const app = express();
  app.use(express.json());
  app.use('/payroll', require('../routes/payroll.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/payroll/submit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ _id: paidRunId, employees: [{ id: employeeId }], period: { month: 11, year: 2026, paymentSchedule: 'Monthly' } }),
  });
  assert.equal(response.status, 409);
  assert.equal(updateFilter.status, 'draft');
  assert.equal(updateFilter.processedBy, String(user._id));
  assert.equal(String(updateFilter._id), String(paidRunId));
  assert.equal(removeDrafts.mock.calls.length, 0);
});
