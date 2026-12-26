const DEFAULT_SCHEDULE = {
  startTime: '09:00',
  timezone: 'Africa/Lagos',
  graceMinutes: 20,
  workdays: [1, 2, 3, 4, 5],
};

function validateSchedule(schedule) {
  if (!schedule || !/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.startTime || '')) {
    return 'Start time must be in HH:MM format';
  }
  if (schedule.endTime != null && schedule.endTime !== '') {
    if (typeof schedule.endTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.endTime)) {
      return 'End time must be in HH:MM format';
    }
    if (schedule.endTime <= schedule.startTime) return 'End time must be after start time on the same day';
  }
  if (typeof schedule.timezone !== 'string' || !schedule.timezone.trim()) return 'Invalid attendance timezone';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: schedule.timezone }).format();
  } catch {
    return 'Invalid attendance timezone';
  }
  if (!Number.isInteger(schedule.graceMinutes) || schedule.graceMinutes < 0 || schedule.graceMinutes > 1439) {
    return 'Grace period must be between 0 and 1439 minutes';
  }
  if (!Array.isArray(schedule.workdays) || schedule.workdays.length === 0 ||
      schedule.workdays.some(day => !Number.isInteger(day) || day < 0 || day > 6) ||
      new Set(schedule.workdays).size !== schedule.workdays.length) {
    return 'Select at least one valid working day';
  }
  const [hours, minutes] = schedule.startTime.split(':').map(Number);
  if (hours * 60 + minutes + schedule.graceMinutes >= 1440) {
    return 'Start time plus grace period must be before midnight';
  }
  return null;
}

function validateShiftSchedule(shiftSchedule) {
  if (shiftSchedule === null) return null;
  if (!shiftSchedule || typeof shiftSchedule !== 'object' || Array.isArray(shiftSchedule)) {
    return 'Shift must include a start and end time';
  }
  if (typeof shiftSchedule.startTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(shiftSchedule.startTime) ||
      typeof shiftSchedule.endTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(shiftSchedule.endTime)) {
    return 'Shift start and end times must be in HH:MM format';
  }
  if (shiftSchedule.endTime <= shiftSchedule.startTime) {
    return 'Shift end time must be after its start time on the same day';
  }
  return null;
}

function localTime(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const weekdays = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    seconds: Number(values.hour) * 3600 + Number(values.minute) * 60 + Number(values.second),
    milliseconds: date.getUTCMilliseconds(),
    weekday: weekdays[values.weekday],
  };
}

function isLate(date, schedule) {
  const [hours, minutes] = schedule.startTime.split(':').map(Number);
  const time = localTime(date, schedule.timezone);
  if (!schedule.workdays.includes(time.weekday)) return false;
  return time.seconds * 1000 + time.milliseconds > (hours * 60 + minutes + schedule.graceMinutes) * 60000;
}

function validateLocation(location) {
  if (!location || location.status === 'unavailable') return { status: 'unavailable' };
  const { latitude, longitude, accuracy } = location;
  if (location.status !== 'available' ||
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      !Number.isFinite(accuracy) || accuracy < 0) {
    throw new Error('Invalid location');
  }
  return { status: 'available', latitude, longitude, accuracy };
}

function scheduleForWorkRequest(schedule, request) {
  if (!['hybrid', 'half-day'].includes(request?.type) || request.status !== 'approved') return schedule;
  return { ...schedule, startTime: request.startTime, endTime: request.endTime || schedule.endTime, timezone: request.timezone, graceMinutes: request.graceMinutes };
}

function scheduleForEmployee(schedule, employee) {
  if (!employee?.shiftSchedule) return schedule;
  const error = validateShiftSchedule(employee.shiftSchedule);
  if (error) throw new Error(`Invalid employee shift schedule: ${error}`);
  return {
    ...schedule,
    startTime: employee.shiftSchedule.startTime,
    endTime: employee.shiftSchedule.endTime,
  };
}

// Checkout classification is advisory and reflects the schedule at checkout,
// or the snapshot saved with a regularization request; it never closes a shift.
function assessCheckout(checkOutTime, date, schedule, request) {
  const effective = scheduleForWorkRequest(schedule, request);
  if (!effective?.endTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(effective.endTime)) return null;
  const checkout = localTime(checkOutTime, effective.timezone);
  const workday = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (!effective.workdays.includes(workday) && !(['hybrid', 'half-day'].includes(request?.type) && request.status === 'approved')) return null;
  const [hours, minutes] = effective.endTime.split(':').map(Number);
  return {
    early: checkout.date < date || (checkout.date === date && checkout.seconds < (hours * 60 + minutes) * 60),
    scheduledEndTime: effective.endTime,
    timezone: effective.timezone,
  };
}

function teamStatus({ checkIn, verifiedLeave, unverifiedLeave, now, schedule, halfDay }) {
  if (verifiedLeave) return 'leave';
  if (checkIn) return checkIn.status;
  if (unverifiedLeave) return 'leave-unverified';
  if (halfDay?.status === 'approved' && ['hybrid', 'half-day'].includes(halfDay.type)) {
    const time = localTime(now, halfDay.timezone);
    const [hours, minutes] = halfDay.startTime.split(':').map(Number);
    if (time.date === halfDay.date && time.seconds < (hours * 60 + minutes) * 60) return 'off';
    schedule = scheduleForWorkRequest(schedule, halfDay);
  }
  if (!schedule.workdays.includes(localTime(now, schedule.timezone).weekday)) return 'off';
  return isLate(now, schedule) ? 'absent' : 'pending';
}

function weekDates(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const current = new Date(day.getTime() + index * 86400000);
    return current.toISOString().slice(0, 10);
  });
}

function weeklyAttendance({ now, schedule, employee, records, leaves, workRequests }) {
  const today = localTime(now, schedule.timezone).date;
  const startDate = employee.startDate ? new Date(employee.startDate).toISOString().slice(0, 10) : null;
  return weekDates(today).map(date => {
    const record = records.find(item => item.date === date);
    const dailyLeaves = leaves.filter(item =>
      new Date(item.fromDate).toISOString().slice(0, 10) <= date &&
      new Date(item.toDate).toISOString().slice(0, 10) >= date);
    const verifiedLeave = dailyLeaves.some(item => item.authenticatedSubmission && item.adminApproved &&
      String(item.attendanceEmployee) === String(employee._id));
    const unverifiedLeave = dailyLeaves.some(item => !item.authenticatedSubmission || !item.adminApproved ||
      String(item.attendanceEmployee) !== String(employee._id));
    const requests = workRequests.filter(item => item.date === date && item.status === 'approved');
    const halfDay = requests.find(item => ['hybrid', 'half-day'].includes(item.type));
    const workingDay = schedule.workdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay());
    let status;
    if (record) status = record.status;
    else if (verifiedLeave) status = 'leave';
    else if (unverifiedLeave) status = 'leave-unverified';
    else if (startDate && date < startDate) status = 'not-employed';
    else if (!workingDay) status = 'off';
    else if (date > today) status = 'upcoming';
    else if (date < today) status = startDate && employee.status === 'Active' ? 'absent' : 'unknown';
    else {
      status = teamStatus({ now, schedule, halfDay, unverifiedLeave: employee.status === 'On Leave' });
      if (status === 'absent' && !startDate) status = 'unknown';
    }
    return {
      date, status, inferred: status === 'absent',
      leave: verifiedLeave,
      workFromHome: requests.some(item => ['remote', 'work-from-home'].includes(item.type)),
      halfDay: halfDay ? { startTime: halfDay.startTime, endTime: halfDay.endTime, timezone: halfDay.timezone } : null,
      checkInTime: record?.checkInTime || null,
      checkOutTime: record?.checkOutTime || null,
      checkoutAssessment: record?.checkoutAssessment || null,
    };
  });
}

function workingDaysBetween(fromDate, toDate) {
  let count = 0;
  for (let time = Date.parse(`${fromDate}T00:00:00Z`); time <= Date.parse(`${toDate}T00:00:00Z`); time += 86400000) {
    const weekday = new Date(time).getUTCDay();
    if (weekday !== 0 && weekday !== 6) count++;
  }
  return count;
}

function validateRequestId(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(value)) throw new Error('Invalid request id');
  return value;
}

module.exports = { DEFAULT_SCHEDULE, validateSchedule, validateShiftSchedule, localTime, isLate, validateLocation, validateRequestId, teamStatus, scheduleForEmployee, scheduleForWorkRequest, assessCheckout, workingDaysBetween, weekDates, weeklyAttendance };
