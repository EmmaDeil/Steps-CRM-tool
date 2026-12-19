const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
const User = require('../models/User');
const Role = require('../models/Role');
const { checkSecurityPermission } = require('../middleware/securityAuth');
const auditProfilePicture = require('../utils/auditProfilePicture');

test('only authorized log viewers can retrieve an event photo snapshot', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const logId = new mongoose.Types.ObjectId();
  let role = 'Admin';
  let found = true;
  t.mock.method(User, 'findById', async () => ({ _id: userId, status: 'Active', role }));
  t.mock.method(Role, 'findOne', async () => ({ permissions: { security: { viewLogs: false } } }));
  const Model = {
    findById(id) {
      assert.equal(id, String(logId));
      return { select: async (projection) => {
        assert.equal(projection, '+actor.profilePicture');
        return found ? { actor: { profilePicture: 'data:image/png;base64,aGVsbG8=' } } : null;
      } };
    },
  };
  const app = express();
  app.get('/logs/:id/photo', checkSecurityPermission('viewLogs'), auditProfilePicture(Model));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/logs/${logId}/photo`;
  const headers = { Authorization: `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET)}` };
  assert.equal((await fetch(url)).status, 401);
  role = 'Viewer';
  assert.equal((await fetch(url, { headers })).status, 403);
  role = 'Admin';
  const response = await fetch(url, { headers });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^image\/png/);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(await response.text(), 'hello');
  found = false;
  assert.equal((await fetch(url, { headers })).status, 404);
});
