const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { authenticator } = require('otplib');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'mfa-test-secret';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'mfa-test-refresh-secret';
const auth = require('../middleware/auth');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

test('MFA enrollment preserves active credentials and returns recovery codes', async (t) => {
  const user = { _id: '507f1f77bcf86cd799439011', email: 'person@example.test', fullName: 'Test Person', mfaEnabled: false };
  let auditFails = false;
  let changeBeforeConfirm = false;
  t.mock.method(auth, 'authMiddleware', (req, res, next) => { req.user = user; next(); });
  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...user }) }));
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    if (changeBeforeConfirm && filter.mfaSecret) {
      user.mfaSecret = authenticator.generateSecret();
      changeBeforeConfirm = false;
    }
    if (user.mfaEnabled || (filter.mfaSecret && filter.mfaSecret !== user.mfaSecret)) return null;
    Object.assign(user, update.$set);
    return { ...user };
  });
  t.mock.method(AuditLog, 'create', async () => {
    if (auditFails) throw new Error('audit unavailable');
    return {};
  });
  t.mock.method(console, 'error', () => {});

  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/mfaSetup.routes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = (path, body = {}) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  let response = await post('mfa-setup');
  assert.equal(response.status, 200);
  const setup = await response.json();
  assert.equal(setup.data.secret, user.mfaSecret);
  assert.match(setup.data.qrCode, /^data:image\/png;base64,/);

  response = await post('mfa-confirm', { code: 'abc' });
  assert.equal(response.status, 400);
  assert.equal(user.mfaEnabled, false);

  response = await post('mfa-confirm', { code: authenticator.generate(setup.data.secret) });
  assert.equal(response.status, 200);
  const confirmed = await response.json();
  assert.equal(user.mfaEnabled, true);
  assert.equal(confirmed.data.backupCodes.length, 8);
  assert.deepEqual(confirmed.data.backupCodes, user.mfaBackupCodes);

  response = await post('mfa-setup');
  assert.equal(response.status, 409);
  assert.equal(user.mfaSecret, setup.data.secret);
  response = await post('mfa-confirm', { code: authenticator.generate(setup.data.secret) });
  assert.equal(response.status, 409);
  assert.deepEqual(user.mfaBackupCodes, confirmed.data.backupCodes);

  user.mfaEnabled = false;
  response = await post('mfa-setup');
  const secondSetup = await response.json();
  changeBeforeConfirm = true;
  response = await post('mfa-confirm', { code: authenticator.generate(secondSetup.data.secret) });
  assert.equal(response.status, 409);
  assert.equal(user.mfaEnabled, false);

  response = await post('mfa-setup');
  const thirdSetup = await response.json();
  auditFails = true;
  response = await post('mfa-confirm', { code: authenticator.generate(thirdSetup.data.secret) });
  assert.equal(response.status, 200);
  const withWarning = await response.json();
  assert.match(withWarning.auditWarning, /audit event/i);
  assert.equal(withWarning.data.backupCodes.length, 8);
  assert.equal(user.mfaEnabled, true);
});
