const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const ArchivedLog = require('../models/ArchivedLog');
const { auditRequestContext, getClientIP } = require('../utils/auditContext');
const { removeUserAuditDetails, removeAttendanceLocation } = require('../utils/auditPrivacy');

function request(user) {
  return {
    user,
    socket: { remoteAddress: '::ffff:192.0.2.5' },
    headers: { 'x-forwarded-for': '203.0.113.1', 'user-agent': 'Test browser' },
    get(name) { return this.headers[name]; },
  };
}

async function validateInRequest(req, fields = {}) {
  return new Promise((resolve, reject) => {
    auditRequestContext(req, null, async () => {
      try {
        const log = new AuditLog({ action: 'Login', description: 'test', ipAddress: 'forged', ...fields });
        await log.validate();
        resolve(log);
      } catch (error) {
        reject(error);
      }
    });
  });
}

test('audit context snapshots the authenticated account and direct peer without exposing the photo in JSON', async () => {
  const picture = 'data:image/png;base64,aGVsbG8=';
  const user = { _id: new mongoose.Types.ObjectId(), firstName: 'Ada', lastName: 'Test', email: 'ada@example.test', role: 'Editor', profilePicture: picture };
  const log = await validateInRequest(request(user), {
    actor: { userId: 'forged', userName: 'Forged', userEmail: 'forged@example.test' },
  });
  user.profilePicture = 'changed';
  assert.equal(log.actor.userId, String(user._id));
  assert.equal(log.actor.userEmail, user.email);
  assert.equal(log.actor.identitySource, 'authenticated');
  assert.equal(log.actor.profilePicture, picture);
  assert.equal(log.actor.photoCaptured, true);
  assert.equal(log.ipAddress, '192.0.2.5');
  assert.equal(log.ipSource, 'direct');
  assert.equal(JSON.parse(JSON.stringify(log)).actor.profilePicture, undefined);
  const archived = new ArchivedLog({
    actor: log.actor, action: log.action, ipAddress: log.ipAddress,
    description: log.description, status: log.status, timestamp: new Date(), originalId: log._id,
  });
  await archived.validate();
  assert.equal(archived.actor.profilePicture, picture);
  assert.equal(JSON.parse(JSON.stringify(archived)).actor.profilePicture, undefined);
  log.isNew = false;
  await new Promise((resolve, reject) => {
    auditRequestContext(request({ ...user, email: 'different@example.test' }), null, () => {
      log.validate().then(resolve, reject);
    });
  });
  assert.equal(log.actor.userEmail, 'ada@example.test');
  assert.equal(log.actor.profilePicture, picture);
  assert.equal(getClientIP({ socket: { remoteAddress: '2001:db8::1' }, headers: { 'x-real-ip': '203.0.113.3' } }), '2001:db8::1');
  assert.equal(getClientIP({ socket: {}, headers: { 'x-forwarded-for': '203.0.113.3' } }), 'Unknown');
});

test('failed login and external picture URLs cannot create authenticated photo snapshots', async () => {
  const user = { _id: new mongoose.Types.ObjectId(), email: 'ada@example.test', profilePicture: 'https://example.test/photo.png' };
  const failed = await validateInRequest(request(user), {
    action: 'Failed Login',
    actor: { userId: String(user._id), userName: 'Claimed', profilePicture: 'data:image/png;base64,aGVsbG8=', photoCaptured: true },
  });
  assert.equal(failed.actor.identitySource, 'unverified');
  assert.equal(failed.actor.photoCaptured, false);
  assert.equal(failed.actor.profilePicture, undefined);
  const success = await validateInRequest(request(user));
  assert.equal(success.actor.identitySource, 'authenticated');
  assert.equal(success.actor.photoCaptured, false);
});

test('privacy cleanup removes sensitive snapshots from active and archived logs', async (t) => {
  const calls = [];
  t.mock.method(AuditLog, 'updateMany', async (...args) => { calls.push(args); });
  t.mock.method(ArchivedLog, 'updateMany', async (...args) => { calls.push(args); });
  const session = {};
  await removeUserAuditDetails('user-id', session);
  await removeAttendanceLocation('employee-id', session);
  assert.equal(calls.length, 4);
  for (const [filter, update, options] of calls.slice(0, 2)) {
    assert.deepEqual(filter, { 'actor.userId': 'user-id' });
    assert.equal(update.$unset.loginLocation, 1);
    assert.equal(update.$unset['actor.profilePicture'], 1);
    assert.equal(update.$set['actor.photoCaptured'], false);
    assert.equal(options.session, session);
  }
  for (const [filter, update] of calls.slice(2)) {
    assert.equal(filter['metadata.employeeId'], 'employee-id');
    assert.equal(update.$unset.attendanceLocation, 1);
  }
});
