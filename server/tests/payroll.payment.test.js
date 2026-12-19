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
const security = require('../middleware/securityAuth');
const PayrollRun = require('../models/PayrollRun');
const JournalEntry = require('../models/JournalEntry');
const Employee = require('../models/Employee');
const AuditLog = require('../models/AuditLog');

test('marking payroll paid commits the journal and matching payslip snapshot together', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'admin@example.test', role: 'Admin' };
  const employeeId = new mongoose.Types.ObjectId();
  const approvedRun = new PayrollRun({
    status: 'approved', currency: 'NGN',
    period: { month: 11, year: 2026, paymentSchedule: 'Monthly', startDate: '2026-12-01', endDate: '2026-12-31' },
    payRates: { regularRate: 0, overtimeRate: 0 }, deductions: { taxRate: 10 },
    employees: [{ id: employeeId, name: 'Test Employee', baseSalary: 1000 }],
  });
  await approvedRun.validate();
  let stored = approvedRun.toObject();
  stored.employees[0].netPay = 875;
  stored.totals.totalNetPay = 875;
  let pendingRun;
  let pendingJournals;
  const journals = [];
  let failSave = true;
  const session = {
    withTransaction: async (fn) => {
      pendingRun = null;
      pendingJournals = [];
      await fn();
      if (pendingRun) stored = pendingRun;
      journals.push(...pendingJournals);
    },
    endSession: async () => {},
  };
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = user; next(); });
  t.mock.method(security, 'checkSecurityRole', () => (req, res, next) => next());
  t.mock.method(mongoose, 'startSession', async () => session);
  t.mock.method(PayrollRun, 'findById', () => ({
    session: async () => new PayrollRun(stored),
    lean: async () => stored,
  }));
  t.mock.method(PayrollRun.prototype, 'save', async function (options) {
    assert.equal(options.session, session);
    assert.equal(this.$where.status, 'approved');
    if (failSave) throw new Error('simulated write failure');
    pendingRun = this.toObject();
    return this;
  });
  t.mock.method(JournalEntry, 'create', async (entries, options) => {
    assert.equal(options.session, session);
    pendingJournals.push(entries[0]);
    return [{ _id: new mongoose.Types.ObjectId() }];
  });
  t.mock.method(AuditLog, 'create', async () => ({}));
  t.mock.method(Employee, 'findById', () => ({ lean: async () => null }));
  const app = express();
  app.use(express.json());
  app.use('/payroll', require('../routes/payroll.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/payroll`;
  const markPaid = () => fetch(`${base}/runs/${stored._id}/status`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'paid' }),
  });
  assert.equal((await markPaid()).status, 500);
  assert.equal(stored.status, 'approved');
  assert.equal(journals.length, 0);
  failSave = false;
  assert.equal((await markPaid()).status, 200);
  assert.equal(stored.status, 'paid');
  assert.equal(stored.employees[0].netPay, 875);
  assert.equal(journals[0].currency, 'NGN');
  assert.equal(journals[0].lineItems.find(line => line.account === 'Cash / Bank').credit, 875);
  assert.equal((await fetch(`${base}/payslips/${stored._id}/${employeeId}/pdf`)).status, 200);
  assert.equal((await markPaid()).status, 409);
  assert.equal(journals.length, 1);
});
