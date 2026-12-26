const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'test-secret-tasks-auth';
process.env.JWT_REFRESH_SECRET = 'test-refresh-tasks-auth';

const Organization = require('../models/Organization');
const User = require('../models/User');
const passwordValidator = require('../utils/passwordValidator');

test('organization registration creates org-scoped admin without global CRM Admin privilege', async (t) => {
  const orgs = [];
  const users = [];

  t.mock.method(passwordValidator, 'validatePassword', async () => ({ valid: true }));
  t.mock.method(Organization, 'findOne', () => ({ select: () => ({ lean: async () => null }) }));
  t.mock.method(Organization, 'create', async (doc) => {
    const org = { ...doc, _id: new mongoose.Types.ObjectId() };
    orgs.push(org);
    return org;
  });
  t.mock.method(Organization, 'updateOne', async () => ({ modifiedCount: 1 }));
  t.mock.method(User, 'findOne', () => ({ select: () => ({ lean: async () => null }) }));
  t.mock.method(User, 'create', async (doc) => {
    const user = {
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      fullName: `${doc.firstName} ${doc.lastName}`,
    };
    users.push(user);
    return user;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/workspaceAuth.routes'));

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/organization/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      organizationName: 'Acme Corp',
      domain: 'acme-corp',
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@acme.test',
      password: 'Password!123',
      plan: 'pro',
    }),
  });

  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(users[0].role, 'user');
  assert.equal(users[0].organizationRole, 'admin');
  assert.equal(String(users[0].organizationId), String(orgs[0]._id));
  assert.equal(users[0].permissions.modules[0].moduleName, 'Tasks');
  assert.equal(users[0].permissions.modules[0].accessLevel, 'manage');
});

test('task invitations cannot be created or used, including existing links', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/api/invites', require('../routes/invites.routes'));

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const base = `http://127.0.0.1:${server.address().port}/api/invites`;
  for (const [method, path] of [
    ['POST', ''],
    ['POST', '/create'],
    ['GET', '/validate/existing-link'],
    ['POST', '/accept/existing-link'],
  ]) {
    const response = await fetch(`${base}${path}`, { method });
    assert.equal(response.status, 410, `${method} ${path}`);
    assert.match((await response.json()).error, /no longer available/i);
  }
});
