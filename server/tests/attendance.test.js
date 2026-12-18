const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SCHEDULE, validateSchedule, localTime, isLate, validateLocation, teamStatus, workingDaysBetween } = require('../utils/attendance');

test('attendance day and late threshold use the configured timezone', () => {
  assert.equal(localTime(new Date('2026-12-17T23:30:00Z'), 'Africa/Lagos').date, '2026-12-18');
  assert.equal(isLate(new Date('2026-12-18T08:20:00Z'), DEFAULT_SCHEDULE), false);
  assert.equal(isLate(new Date('2026-12-18T08:20:00.001Z'), DEFAULT_SCHEDULE), true);
  assert.equal(isLate(new Date('2026-12-18T08:20:01Z'), DEFAULT_SCHEDULE), true);
  assert.equal(isLate(new Date('2026-12-19T12:00:00Z'), DEFAULT_SCHEDULE), false);
  assert.equal(localTime(new Date('2026-12-18T08:00:00Z'), 'Africa/Lagos').weekday, 5);
});

test('leave usage counts weekdays inclusively', () => {
  assert.equal(workingDaysBetween('2026-12-18', '2026-12-21'), 2);
  assert.equal(workingDaysBetween('2026-12-19', '2026-12-20'), 0);
});

test('daily status handles grace, workdays, leave and check-ins', () => {
  const input = { now: new Date('2026-12-18T08:20:00Z'), schedule: DEFAULT_SCHEDULE };
  assert.equal(teamStatus(input), 'pending');
  assert.equal(teamStatus({ ...input, now: new Date('2026-12-18T08:20:00.001Z') }), 'absent');
  assert.equal(teamStatus({ ...input, now: new Date('2026-12-19T12:00:00Z') }), 'off');
  assert.equal(teamStatus({ ...input, checkIn: { status: 'late' } }), 'late');
  assert.equal(teamStatus({ ...input, verifiedLeave: true, checkIn: { status: 'late' } }), 'leave');
  assert.equal(teamStatus({ ...input, unverifiedLeave: true }), 'leave-unverified');
});

test('schedule rejects invalid timezones, workdays, and thresholds crossing midnight', () => {
  assert.equal(validateSchedule(DEFAULT_SCHEDULE), null);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, timezone: 'Africa/lagso' }), /timezone/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, timezone: '' }), /timezone/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, workdays: [] }), /working day/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, workdays: [1, 1] }), /working day/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, startTime: '23:50', graceMinutes: 20 }), /midnight/);
});

test('location may be unavailable, but provided coordinates must be valid', () => {
  assert.deepEqual(validateLocation({ status: 'unavailable' }), { status: 'unavailable' });
  assert.deepEqual(validateLocation({ status: 'available', latitude: 0, longitude: 0, accuracy: 10 }), {
    status: 'available', latitude: 0, longitude: 0, accuracy: 10,
  });
  assert.throws(() => validateLocation({ status: 'available', latitude: 91, longitude: 0, accuracy: 1 }), /Invalid/);
  assert.throws(() => validateLocation({ status: 'available', latitude: 0, longitude: 0, accuracy: -1 }), /Invalid/);
});
