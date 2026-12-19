const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
const auth = require('../middleware/auth');
const Employee = require('../models/Employee');
const AuditLog = require('../models/AuditLog');

test('employee activity uses current audit metadata and restricts access', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), role: 'user' };
  const employee = { _id: new mongoose.Types.ObjectId(), userRef: user._id };
  let filter;
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = user; next(); });
  t.mock.method(Employee, 'find', () => {
    const query = { limit: () => query, lean: async () => [employee] };
    return query;
  });
  t.mock.method(AuditLog, 'find', value => {
    filter = value;
    const query = { sort: () => query, limit: () => query, lean: async () => [{
      _id: new mongoose.Types.ObjectId(), action: 'User Updated', description: 'HR updated details',
      actor: { userName: 'HR' }, metadata: { changes: [{ field: 'salary', newValue: 123 }] },
    }] };
    return query;
  });
  const app = express();
  app.use('/employees', require('../routes/employeeActivity.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/employees`;
  const response = await fetch(`${base}/${employee._id}/activity`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data[0].description, 'Your employee profile was updated.');
  assert.equal(body.data[0].actorName, undefined);
  assert.equal(body.data[0].metadata, undefined);
  assert.ok(filter.$or.some(term => term['metadata.employeeId'] === String(employee._id)));
  assert.ok(filter.action.$in.includes('User Updated'));
  assert.equal((await fetch(`${base}/${new mongoose.Types.ObjectId()}/activity`)).status, 403);
  user.role = 'Admin';
  const admin = await (await fetch(`${base}/${employee._id}/activity`)).json();
  assert.equal(admin.data[0].description, 'HR updated details');
  assert.equal(admin.data[0].actorName, 'HR');
});
