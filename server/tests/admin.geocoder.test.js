const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
process.env.JWT_SECRET = 'test-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
const auth = require('../middleware/auth');
const Settings = require('../models/SystemSettings');
const AuditLog = require('../models/AuditLog');

test('only admins can save a safe same-origin reverse-geocoder path', async (t) => {
  let role = 'Admin';
  const settings = { reverseGeocoderPath: '', set(update) { Object.assign(this, update); }, save: async () => {} };
  t.mock.method(auth, 'authMiddleware', (req, res, next) => {
    req.user = { _id: new mongoose.Types.ObjectId(), email: 'admin@example.test', role };
    next();
  });
  t.mock.method(auth, 'requireRole', required => (req, res, next) => {
    if (req.user.role !== required) return res.sendStatus(403);
    next();
  });
  t.mock.method(Settings, 'findOne', async () => settings);
  t.mock.method(AuditLog, 'create', async () => ({}));
  const app = express();
  app.use(express.json());
  app.use('/api/admin', require('../routes/admin.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/admin/system-settings`;
  const patch = path => fetch(url, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reverseGeocoderPath: path }),
  });
  assert.equal((await patch('/geocoder/reverse')).status, 200);
  assert.equal(settings.reverseGeocoderPath, '/geocoder/reverse');
  const updateSettings = body => fetch(url, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal((await updateSettings({ companyName: '  Example Corp  ', currency: 'USD' })).status, 200);
  assert.equal(settings.companyName, 'Example Corp');
  assert.equal(settings.currency, 'USD');
  assert.equal((await updateSettings({ currency: 'invalid' })).status, 400);
  assert.equal(settings.currency, 'USD');
  for (const invalid of ['//example.test/reverse', '/geocoder/../reverse', '/reverse?key=x', 3]) {
    assert.equal((await patch(invalid)).status, 400);
    assert.equal(settings.reverseGeocoderPath, '/geocoder/reverse');
  }
  role = 'user';
  assert.equal((await patch('/reverse')).status, 403);
  role = 'Admin';
  assert.equal((await patch('')).status, 200);
  assert.equal(settings.reverseGeocoderPath, '');
});
