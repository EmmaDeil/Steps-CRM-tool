const test = require('node:test');
const assert = require('node:assert/strict');
const { emailNotificationsEnabled, inAppNotificationsEnabled } = require('../utils/notificationPreferences');

const fakeModel = (doc, { fail = false } = {}) => {
  const query = {
    select() { return this; },
    lean: async () => {
      if (fail) throw new Error('db down');
      return doc;
    },
  };
  return { findOne: () => query, findById: () => query };
};

test('email notifications are on unless explicitly disabled', async () => {
  assert.equal(await emailNotificationsEnabled('a@b.co', { UserModel: fakeModel({ preferences: { emailNotifications: false } }) }), false);
  assert.equal(await emailNotificationsEnabled('a@b.co', { UserModel: fakeModel({ preferences: { emailNotifications: true } }) }), true);
  assert.equal(await emailNotificationsEnabled('a@b.co', { UserModel: fakeModel({}) }), true);
  assert.equal(await emailNotificationsEnabled('a@b.co', { UserModel: fakeModel(null) }), true);
});

test('in-app notifications are on unless explicitly disabled', async () => {
  assert.equal(await inAppNotificationsEnabled('1', { UserModel: fakeModel({ preferences: { inAppNotifications: false } }) }), false);
  assert.equal(await inAppNotificationsEnabled('1', { UserModel: fakeModel({ preferences: {} }) }), true);
});

test('lookup failures never block notifications', async () => {
  assert.equal(await emailNotificationsEnabled('a@b.co', { UserModel: fakeModel(null, { fail: true }) }), true);
  assert.equal(await inAppNotificationsEnabled('1', { UserModel: fakeModel(null, { fail: true }) }), true);
});

test('missing identifiers default to enabled', async () => {
  assert.equal(await emailNotificationsEnabled(''), true);
  assert.equal(await inAppNotificationsEnabled(null), true);
});
