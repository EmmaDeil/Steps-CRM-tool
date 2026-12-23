const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_SCHEDULE, validateSchedule, validateShiftSchedule, localTime, isLate, validateLocation, teamStatus, scheduleForEmployee, scheduleForWorkRequest, assessCheckout, workingDaysBetween, weekDates, weeklyAttendance } = require('../utils/attendance');

test('attendance day and late threshold use the configured timezone', () => {
  assert.equal(localTime(new Date('2026-12-17T23:30:00Z'), 'Africa/Lagos').date, '2026-12-18');
  assert.equal(isLate(new Date('2026-12-18T08:20:00Z'), DEFAULT_SCHEDULE), false);
  assert.equal(isLate(new Date('2026-12-18T08:20:00.001Z'), DEFAULT_SCHEDULE), true);
  assert.equal(isLate(new Date('2026-12-18T08:20:01Z'), DEFAULT_SCHEDULE), true);
  assert.equal(isLate(new Date('2026-12-19T12:00:00Z'), DEFAULT_SCHEDULE), false);
  assert.equal(localTime(new Date('2026-12-18T08:00:00Z'), 'Africa/Lagos').weekday, 5);
});

test('employee shifts override organization start and end times while retaining shared settings', () => {
  const organizationSchedule = { ...DEFAULT_SCHEDULE, endTime: '17:00' };
  const assigned = scheduleForEmployee(organizationSchedule, {
    shiftSchedule: { startTime: '08:00', endTime: '16:00' },
  });
  assert.equal(assigned.startTime, '08:00');
  assert.equal(assigned.endTime, '16:00');
  assert.equal(assigned.timezone, organizationSchedule.timezone);
  assert.equal(assigned.graceMinutes, organizationSchedule.graceMinutes);
  assert.equal(assigned.workdays, organizationSchedule.workdays);
  assert.equal(scheduleForEmployee(organizationSchedule, {}), organizationSchedule);
  assert.equal(isLate(new Date('2026-12-18T07:20:00Z'), assigned), false);
  assert.equal(isLate(new Date('2026-12-18T07:20:00.001Z'), assigned), true);
});

test('employee shift overrides require a valid same-day start and end', () => {
  assert.equal(validateShiftSchedule(null), null);
  assert.equal(validateShiftSchedule({ startTime: '08:00', endTime: '16:00' }), null);
  assert.match(validateShiftSchedule({ startTime: '8:00', endTime: '16:00' }), /HH:MM/);
  assert.match(validateShiftSchedule({ startTime: '16:00', endTime: '08:00' }), /after its start/);
  assert.throws(() => scheduleForEmployee(DEFAULT_SCHEDULE, {
    shiftSchedule: { startTime: '08:00', endTime: '08:00' },
  }), /Invalid employee shift schedule/);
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

test('approved half days use the requested start and retain check-in requirements', () => {
  const halfDay = { type: 'half-day', status: 'approved', date: '2026-12-18', timezone: 'Africa/Lagos', graceMinutes: 20, startTime: '13:00', endTime: '17:00' };
  const input = { schedule: DEFAULT_SCHEDULE, halfDay };
  assert.equal(teamStatus({ ...input, now: new Date('2026-12-18T11:59:59Z') }), 'off');
  assert.equal(teamStatus({ ...input, now: new Date('2026-12-18T12:20:00Z') }), 'pending');
  assert.equal(teamStatus({ ...input, now: new Date('2026-12-18T12:20:00.001Z') }), 'absent');
  assert.equal(teamStatus({ ...input, now: new Date('2026-12-18T12:00:00Z'), checkIn: { status: 'present' } }), 'present');
  assert.equal(isLate(new Date('2026-12-18T12:20:00Z'), scheduleForWorkRequest(DEFAULT_SCHEDULE, halfDay)), false);
  assert.equal(isLate(new Date('2026-12-18T12:20:00.001Z'), scheduleForWorkRequest(DEFAULT_SCHEDULE, halfDay)), true);
  assert.equal(scheduleForWorkRequest(DEFAULT_SCHEDULE, { ...halfDay, status: 'pending' }), DEFAULT_SCHEDULE);
});

test('schedule rejects invalid timezones, workdays, and thresholds crossing midnight', () => {
  assert.equal(validateSchedule(DEFAULT_SCHEDULE), null);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, timezone: 'Africa/lagso' }), /timezone/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, timezone: '' }), /timezone/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, workdays: [] }), /working day/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, workdays: [1, 1] }), /working day/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, startTime: '23:50', graceMinutes: 20 }), /midnight/);
});

test('work end is optional and must be a same-day time after start', () => {
  assert.equal(validateSchedule({ ...DEFAULT_SCHEDULE, endTime: '' }), null);
  assert.equal(validateSchedule({ ...DEFAULT_SCHEDULE, endTime: '17:00' }), null);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, endTime: '25:00' }), /End time/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, endTime: '09:00' }), /after start/);
  assert.match(validateSchedule({ ...DEFAULT_SCHEDULE, endTime: '08:00' }), /after start/);
});

test('checkout uses the configured timezone and end time without blocking checkout', () => {
  const schedule = { ...DEFAULT_SCHEDULE, endTime: '17:00' };
  const assess = time => assessCheckout(new Date(time), '2026-12-18', schedule, null);
  assert.deepEqual(assess('2026-12-18T15:59:59Z'), { early: true, scheduledEndTime: '17:00', timezone: 'Africa/Lagos' });
  assert.equal(assess('2026-12-18T16:00:00Z').early, false);
  assert.equal(assess('2026-12-19T00:00:00Z').early, false);
  assert.equal(assessCheckout(new Date('2026-12-19T12:00:00Z'), '2026-12-19', schedule), null);
  assert.equal(assessCheckout(new Date('2026-12-18T12:00:00Z'), '2026-12-18', DEFAULT_SCHEDULE), null);
  const hybrid = { type: 'hybrid', status: 'approved', startTime: '09:00', endTime: '14:00', timezone: 'Africa/Lagos', graceMinutes: 20 };
  assert.equal(assessCheckout(new Date('2026-12-18T13:00:00Z'), '2026-12-18', schedule, hybrid).early, false);
  assert.equal(assessCheckout(new Date('2026-12-18T12:59:59Z'), '2026-12-18', schedule, hybrid).early, true);
  assert.equal(assessCheckout(new Date('2026-12-18T13:00:00Z'), '2026-12-18', schedule, { ...hybrid, status: 'pending' }).early, true);
});

test('location may be unavailable, but provided coordinates must be valid', () => {
  assert.deepEqual(validateLocation({ status: 'unavailable' }), { status: 'unavailable' });
  assert.deepEqual(validateLocation({ status: 'available', latitude: 0, longitude: 0, accuracy: 10 }), {
    status: 'available', latitude: 0, longitude: 0, accuracy: 10,
  });
  assert.throws(() => validateLocation({ status: 'available', latitude: 91, longitude: 0, accuracy: 1 }), /Invalid/);
  assert.throws(() => validateLocation({ status: 'available', latitude: 0, longitude: 0, accuracy: -1 }), /Invalid/);
});

test('weekly attendance shows arrangements alongside recorded attendance and labels inferred absences', () => {
  const employee = { _id: 'emp', status: 'Active', startDate: new Date('2026-12-01T00:00:00Z') };
  const leaves = [
    { attendanceEmployee: 'emp', authenticatedSubmission: true, adminApproved: true, fromDate: '2026-12-15', toDate: '2026-12-15' },
    { attendanceEmployee: 'emp', authenticatedSubmission: true, adminApproved: true, fromDate: '2026-12-17', toDate: '2026-12-17' },
  ];
  const halfDay = { type: 'half-day', status: 'approved', date: '2026-12-18', timezone: 'Africa/Lagos', graceMinutes: 20, startTime: '13:00', endTime: '17:00' };
  const records = [
    { date: '2026-12-16', status: 'late', checkInTime: '2026-12-16T08:30:00Z', checkOutTime: '2026-12-16T16:00:00Z' },
    { date: '2026-12-17', status: 'present', checkInTime: '2026-12-17T08:00:00Z' },
  ];
  const workRequests = [
    { type: 'work-from-home', status: 'approved', date: '2026-12-16' },
    { ...halfDay, date: '2026-12-16' },
    halfDay,
    { type: 'work-from-home', status: 'pending', date: '2026-12-18' },
  ];
  const week = weeklyAttendance({ now: new Date('2026-12-18T10:00:00Z'), schedule: DEFAULT_SCHEDULE, employee, records, leaves, workRequests });
  assert.deepEqual(week.map(day => day.status), ['absent', 'leave', 'late', 'present', 'off', 'off', 'off']);
  assert.equal(week[0].inferred, true);
  assert.equal(week[2].workFromHome, true);
  assert.equal(week[2].halfDay.startTime, '13:00');
  assert.equal(week[3].leave, true);
  assert.equal(week[3].checkOutTime, null);
  assert.equal(week[4].workFromHome, false);
});

test('weekly attendance uses the local week and does not invent absences or future records', () => {
  assert.equal(weekDates(localTime(new Date('2026-12-20T23:30:00Z'), 'Africa/Lagos').date)[0], '2026-12-21');
  const input = {
    now: new Date('2026-12-16T12:00:00Z'), schedule: DEFAULT_SCHEDULE,
    employee: { _id: 'emp', status: 'Active' }, records: [], leaves: [], workRequests: [],
  };
  const week = weeklyAttendance(input);
  assert.deepEqual(week.map(day => day.status), ['unknown', 'unknown', 'unknown', 'upcoming', 'upcoming', 'off', 'off']);
  const withStart = weeklyAttendance({ ...input, employee: { ...input.employee, startDate: '2026-12-15' } });
  assert.equal(withStart[0].status, 'not-employed');
  assert.equal(withStart[1].status, 'absent');
});
