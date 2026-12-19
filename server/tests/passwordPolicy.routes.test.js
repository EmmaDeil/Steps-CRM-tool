const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const SecuritySettings = require('../models/SecuritySettings');
const router = require('../routes/passwordPolicy.routes');

test('password policy endpoint returns the public policy and reports database errors', async (t) => {
  const app = express();
  app.use('/api/auth', router);
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/auth/password-policy`;

  const findOne = t.mock.method(SecuritySettings, 'findOne', async () => ({
    passwordPolicy: {
      enabled: true,
      minLength: 12,
      uppercaseRequired: true,
      lowercaseRequired: false,
      numberRequired: true,
      specialChars: true,
    },
  }));
  let response = await fetch(url);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    enabled: true,
    minLength: 12,
    uppercaseRequired: true,
    lowercaseRequired: false,
    numberRequired: true,
    specialChars: true,
  });

  findOne.mock.mockImplementation(async () => null);
  response = await fetch(url);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { enabled: false, minLength: 8 });

  findOne.mock.mockImplementation(async () => { throw new Error('database unavailable'); });
  t.mock.method(console, 'error', () => {});
  response = await fetch(url);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { success: false, error: 'Failed to fetch password policy' });
});
