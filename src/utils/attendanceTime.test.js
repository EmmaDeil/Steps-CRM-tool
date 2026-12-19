import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCheckedInDuration } from './attendanceTime.js';

test('checked-in duration updates across minutes, hours, and days', () => {
  const start = '2026-12-18T09:00:00.000Z';
  const time = Date.parse(start);
  assert.equal(formatCheckedInDuration(start, time), '0h 0m 0s');
  assert.equal(formatCheckedInDuration(start, time + 61000), '0h 1m 1s');
  assert.equal(formatCheckedInDuration(start, time + 90061000), '25h 1m 1s');
  assert.equal(formatCheckedInDuration(start, time - 1000), '0h 0m 0s');
  assert.equal(formatCheckedInDuration('invalid', time), null);
  assert.equal(formatCheckedInDuration(null, time), null);
});
