const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');
const { setStorageAdapter } = require('../services/storage');

test('health endpoints report live, ready, and db-coupled status accurately', async (t) => {
  const prevState = mongoose.connection.readyState;
  setStorageAdapter({
    provider: 'mock',
    async healthCheck() {
      return { ok: true, provider: 'mock' };
    },
  });
  t.after(() => {
    Object.defineProperty(mongoose.connection, 'readyState', { value: prevState, configurable: true });
    setStorageAdapter(null);
  });

  const app = express();
  app.use('/api/health', require('../routes/health.routes'));

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const base = `http://127.0.0.1:${server.address().port}/api/health`;

  // Live probe always returns 200
  const live = await fetch(`${base}/live`);
  assert.equal(live.status, 200);
  assert.equal((await live.json()).data.status, 'alive');

  // When DB is disconnected, / and /ready return 503
  Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
  assert.equal((await fetch(base)).status, 503);
  assert.equal((await fetch(`${base}/ready`)).status, 503);

  // When DB is connected and storage is healthy, / and /ready return 200
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  const health = await fetch(base);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).data.status, 'healthy');

  const ready = await fetch(`${base}/ready`);
  assert.equal(ready.status, 200);
  const readyJson = await ready.json();
  assert.equal(readyJson.data.status, 'ready');
  assert.equal(readyJson.data.checks.storage.ok, true);
});
