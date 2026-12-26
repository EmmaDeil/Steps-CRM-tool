import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveQueueItem, readQueue } from './attendanceQueue.js';

test('old actions remain available until individually archived', () => {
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
  assert.deepEqual(readQueue('user1'), items);
  assert.deepEqual(archiveQueueItem('user1', 'checkout-1'), [items[0]]);
  assert.deepEqual(readQueue('user1'), [items[0]]);
  assert.deepEqual(JSON.parse(localStorage.getItem('attendanceQueueArchive:user1')), [items[1]]);
});
