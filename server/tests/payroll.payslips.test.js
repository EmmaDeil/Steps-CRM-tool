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
const { payslipLines } = require('../utils/payslipPdf');

test('payslip details use the paid snapshot and actual payroll period', () => {
  const run = {
    period: { paymentSchedule: 'Bi-weekly', startDate: '2026-12-01T00:00:00Z', endDate: '2026-12-14T00:00:00Z' },
    paidAt: '2026-12-15T00:00:00Z', currency: 'NGN',
    deductions: { healthInsurance: 100, otherDeductions: 50 },
    payRates: { overtimeRate: 500 },
  };
  const employee = {
    name: 'Test Employee', baseSalary: 10000, bonus: 2000, allowances: 500,
    overtime: 2, commission: 250, grossPay: 13750, taxAmount: 1000,
    pensionAmount: 500, personalDeductions: 200, advanceDeduction: 300, netPay: 11600,
  };
  const lines = payslipLines(run, employee);
  assert.ok(lines.includes('Payroll schedule: Bi-weekly'));
  assert.ok(lines.includes('Period: 2026-12-01 to 2026-12-14'));
  assert.ok(lines.includes('Overtime pay (2 hours): 1,000.00'));
  assert.ok(lines.includes('Gross pay: 13,750.00'));
  assert.ok(lines.includes('Net pay: 11,600.00'));
  assert.ok(payslipLines({ ...run, currency: undefined }, employee).includes('Currency: Not recorded'));
  assert.ok(payslipLines({ ...run, currencySource: 'paid' }, employee).includes('Currency: NGN (configured when marked paid)'));
});

test('employees only see their own paid payslips through a consistent link', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), role: 'user' };
  const employee = { _id: new mongoose.Types.ObjectId(), userRef: user._id };
  const otherId = new mongoose.Types.ObjectId();
  const run = { _id: new mongoose.Types.ObjectId(), status: 'paid', employees: [{ id: employee._id, name: 'Employee', netPay: 42 }, { id: otherId, name: 'Other' }] };
  let matches = [employee];
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = user; next(); });
  t.mock.method(Employee, 'find', () => {
    const query = { limit: () => query, lean: async () => matches };
    return query;
  });
  t.mock.method(PayrollRun, 'find', filter => {
    assert.equal(filter.status, 'paid');
    assert.equal(String(filter['employees.id']), String(employee._id));
    const query = { sort: () => query, lean: async () => [run] };
    return query;
  });
  t.mock.method(PayrollRun, 'findById', () => ({ lean: async () => run }));
  const app = express();
  app.use('/payroll', require('../routes/payroll.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/payroll/payslips`;
  const list = await (await fetch(base)).json();
  assert.equal(list.data.length, 1);
  assert.equal(String(list.data[0].employee.id), String(employee._id));
  assert.equal((await fetch(`${base}/${run._id}/${employee._id}`)).status, 200);
  assert.equal((await fetch(`${base}/${run._id}/${otherId}`)).status, 403);
  const pdf = await fetch(`${base}/${run._id}/${employee._id}/pdf`);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get('content-type'), /application\/pdf/);
  assert.equal(pdf.headers.get('cache-control'), 'no-store');
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  assert.equal((await fetch(`${base}/${run._id}/${otherId}/pdf`)).status, 403);
  run.status = 'approved';
  assert.equal((await fetch(`${base}/${run._id}/${employee._id}`)).status, 403);
  assert.equal((await fetch(`${base}/${run._id}/${employee._id}/pdf`)).status, 404);
  run.status = 'paid';
  user.role = 'Admin';
  const ownList = await (await fetch(`${base}?mine=true`)).json();
  assert.equal(ownList.data.length, 1);
  assert.equal(String(ownList.data[0].employee.id), String(employee._id));
  user.role = 'user';
  matches = [];
  assert.equal((await fetch(`${base}?mine=true`)).status, 409);
  matches = [employee, { _id: otherId, userRef: user._id }];
  assert.equal((await fetch(base)).status, 409);
});
