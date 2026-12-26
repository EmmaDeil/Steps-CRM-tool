const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

test('production email requires a sender and uses authenticated TLS with that sender', async t => {
  const values = {
    NODE_ENV: 'production',
    EMAIL_HOST: 'smtp.example.test',
    EMAIL_PORT: '587',
    EMAIL_USER: 'smtp-user',
    EMAIL_PASSWORD: 'smtp-password',
    FRONTEND_URL: 'https://app.example.test',
  };
  const previous = {};
  for (const key of [...Object.keys(values), 'EMAIL_FROM']) previous[key] = process.env[key];
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, values);
  delete process.env.EMAIL_FROM;
  assert.throws(() => require('../utils/emailService'), /EMAIL_FROM/);

  process.env.EMAIL_FROM = 'verified@example.test';
  let transportOptions;
  let message;
  t.mock.method(nodemailer, 'createTransport', options => {
    transportOptions = options;
    return { sendMail: async mail => { message = mail; } };
  });
  const { sendTransactionalEmail } = require('../services/email/taskEmailService');
  const result = await sendTransactionalEmail({ to: 'recipient@example.test', subject: 'Test', text: 'Hello' });
  assert.equal(result.sent, true);
  assert.equal(message.from, 'verified@example.test');
  assert.equal(transportOptions.requireTLS, true);
  assert.notEqual(transportOptions.tls?.rejectUnauthorized, false);
});
