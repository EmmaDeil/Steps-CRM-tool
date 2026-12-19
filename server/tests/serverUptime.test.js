const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateDowntime, HEARTBEAT_INTERVAL_MS } = require('../utils/serverUptime');

const minute = HEARTBEAT_INTERVAL_MS;
const now = Date.UTC(2026, 0, 2, 12, 0, 0);

const beatsEvery = (start, end) => {
  const beats = [];
  for (let time = start; time <= end; time += minute) beats.push(time);
  return beats;
};

test('returns null when no heartbeats exist', () => {
  assert.equal(calculateDowntime([], now), null);
});

test('reports no outages for continuous heartbeats', () => {
  const summary = calculateDowntime(beatsEvery(now - 3 * 60 * minute, now), now);
  assert.equal(summary.outageCount, 0);
  assert.equal(summary.averageDowntimeSeconds, 0);
  assert.equal(summary.availabilityPercent, 100);
});

test('averages downtime across outages inside the 24 hour window', () => {
  const start = now - 6 * 60 * minute;
  const beats = [
    ...beatsEvery(start, start + 60 * minute),
    // 10 minute gap: heartbeats resume at +70m, outage lasts 9 minutes beyond the expected beat
    ...beatsEvery(start + 70 * minute, start + 120 * minute),
    // 20 minute gap
    ...beatsEvery(start + 140 * minute, now),
  ];
  const summary = calculateDowntime(beats, now);
  assert.equal(summary.outageCount, 2);
  assert.equal(summary.totalDowntimeSeconds, (9 + 19) * 60);
  assert.equal(summary.averageDowntimeSeconds, 14 * 60);
  assert.ok(summary.availabilityPercent < 100);
});

test('counts an ongoing gap since the last heartbeat', () => {
  const beats = beatsEvery(now - 60 * minute, now - 10 * minute);
  const summary = calculateDowntime(beats, now);
  assert.equal(summary.outageCount, 1);
  assert.equal(summary.totalDowntimeSeconds, 9 * 60);
});

test('ignores downtime that ended before the 24 hour window', () => {
  const windowStart = now - 24 * 60 * minute;
  const beats = [
    windowStart - 100 * minute,
    windowStart - 50 * minute,
    ...beatsEvery(windowStart - 10 * minute, now),
  ];
  const summary = calculateDowntime(beats, now);
  assert.equal(summary.outageCount, 0);
});
