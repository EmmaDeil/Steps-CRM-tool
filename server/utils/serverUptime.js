const mongoose = require('mongoose');
const ServerHeartbeat = require('../models/ServerHeartbeat');

const HEARTBEAT_INTERVAL_MS = 60 * 1000;
// A gap longer than this between heartbeats is treated as an outage.
const OUTAGE_THRESHOLD_MS = HEARTBEAT_INTERVAL_MS * 2.5;
const WINDOW_MS = 24 * 60 * 60 * 1000;

const recordHeartbeat = async () => {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await ServerHeartbeat.create({ recordedAt: new Date() });
  } catch (error) {
    console.error('Failed to record server heartbeat:', error.message);
  }
};

const startHeartbeat = () => {
  recordHeartbeat();
  const timer = setInterval(recordHeartbeat, HEARTBEAT_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
};

// Pure calculation, exported for testing.
const calculateDowntime = (heartbeatTimes, now = Date.now(), windowMs = WINDOW_MS) => {
  const windowStart = now - windowMs;
  const times = heartbeatTimes.map((time) => new Date(time).getTime()).sort((a, b) => a - b);
  if (times.length === 0) return null;

  const outages = [];
  for (let index = 1; index < times.length; index += 1) {
    if (times[index] - times[index - 1] > OUTAGE_THRESHOLD_MS) {
      outages.push([times[index - 1] + HEARTBEAT_INTERVAL_MS, times[index]]);
    }
  }
  const lastBeat = times[times.length - 1];
  if (now - lastBeat > OUTAGE_THRESHOLD_MS) {
    outages.push([lastBeat + HEARTBEAT_INTERVAL_MS, now]);
  }

  const clipped = outages
    .map(([start, end]) => [Math.max(start, windowStart), Math.min(end, now)])
    .filter(([start, end]) => end > start);

  const totalDowntimeMs = clipped.reduce((sum, [start, end]) => sum + (end - start), 0);
  const monitoringStart = Math.max(windowStart, times[0]);
  const observedMs = Math.max(now - monitoringStart, 1);

  return {
    outageCount: clipped.length,
    totalDowntimeSeconds: Math.round(totalDowntimeMs / 1000),
    averageDowntimeSeconds: clipped.length ? Math.round(totalDowntimeMs / clipped.length / 1000) : 0,
    availabilityPercent: Math.round(Math.max(0, 100 - (totalDowntimeMs / observedMs) * 100) * 100) / 100,
    monitoringSince: new Date(monitoringStart),
  };
};

const getDowntimeSummary = async (now = Date.now()) => {
  const since = new Date(now - WINDOW_MS - OUTAGE_THRESHOLD_MS);
  const beats = await ServerHeartbeat.find({ recordedAt: { $gte: since } })
    .select('recordedAt')
    .sort({ recordedAt: 1 })
    .lean();
  const summary = calculateDowntime(beats.map((beat) => beat.recordedAt), now);
  if (!summary) return { available: false, reason: 'collecting' };
  return { available: true, windowHours: 24, ...summary };
};

module.exports = {
  HEARTBEAT_INTERVAL_MS,
  OUTAGE_THRESHOLD_MS,
  recordHeartbeat,
  startHeartbeat,
  calculateDowntime,
  getDowntimeSummary,
};
