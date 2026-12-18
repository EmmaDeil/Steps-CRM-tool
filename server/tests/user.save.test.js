const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

test('saving a user hashes new passwords and leaves them unchanged on login updates', async (t) => {
  const insert = t.mock.method(User.collection, 'insertOne', async () => ({ acknowledged: true }));
  const update = t.mock.method(User.collection, 'updateOne', async () => ({ acknowledged: true, matchedCount: 1 }));
  const user = new User({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    password: 'example-password',
  });

  await user.save();
  assert.equal(insert.mock.callCount(), 1);
  assert.equal(user.fullName, 'Ada Lovelace');
  assert.notEqual(user.password, 'example-password');
  assert.equal(await user.comparePassword('example-password'), true);

  const originalHash = user.password;
  user.lastLogin = new Date();
  await user.save();
  assert.equal(update.mock.callCount(), 1);
  assert.equal(user.password, originalHash);

  user.password = 'new-password';
  await user.save();
  assert.equal(await user.comparePassword('new-password'), true);
  assert.notEqual(user.password, originalHash);
});

test('saving a user propagates password hashing failures', async (t) => {
  const insert = t.mock.method(User.collection, 'insertOne', async () => ({ acknowledged: true }));
  t.mock.method(bcrypt, 'hash', async () => { throw new Error('hash failed'); });
  const user = new User({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    password: 'example-password',
  });

  await assert.rejects(user.save(), /hash failed/);
  assert.equal(insert.mock.callCount(), 0);
});
