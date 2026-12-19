const mongoose = require('mongoose');

// One document per heartbeat written by the running API process.
// Gaps between heartbeats are used to measure server downtime.
const serverHeartbeatSchema = new mongoose.Schema({
  recordedAt: { type: Date, required: true, default: Date.now, index: true, expires: 7 * 24 * 60 * 60 },
});

module.exports = mongoose.model('ServerHeartbeat', serverHeartbeatSchema);
