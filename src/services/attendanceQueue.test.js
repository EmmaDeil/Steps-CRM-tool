import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveQueueItem, flushQueue, readQueue } from './attendanceQueue.js';

test('legacy replay retains rejected actions and preserves order', async () => {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const items = [
    { id: 'checkin-1', type: 'checkin', clientTimestamp: '2026-01-01T08:00:00Z' },
    { id: 'checkout-1', type: 'checkout', clientTimestamp: '2026-01-01T17:00:00Z' },
  ];
  localStorage.setItem('attendanceQueue:user1', JSON.stringify(items));
  let receivedCheckout;
  const api = {
    create: async () => {},
    checkOut: async data => {
      receivedCheckout = data;
      throw { response: { status: 410 }, serverData: { message: 'Sync closed' } };
    },
  };
  const result = await flushQueue('user1', api);
  assert.equal(result.synced, 1);
  assert.equal(result.rejected[0].message, 'Sync closed');
  assert.equal(receivedCheckout.clientRequestId, 'checkout-1');
  assert.deepEqual(readQueue('user1'), [items[1]]);
  assert.deepEqual(archiveQueueItem('user1', 'checkout-1'), []);
  assert.deepEqual(JSON.parse(localStorage.getItem('attendanceQueueArchive:user1')), [items[1]]);
});
