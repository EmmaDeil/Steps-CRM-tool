const express = require('express');
const mongoose = require('mongoose');
const { getStorageAdapter } = require('../services/storage');
const { getTaskReminderWorkerStatus } = require('../workers/taskReminderWorker');

const router = express.Router();

function buildHealthPayload() {
  const dbConnected = mongoose.connection.readyState === 1;
  const memoryUsage = process.memoryUsage();
  return {
    status: dbConnected ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    database: {
      connected: dbConnected,
      state: mongoose.connection.readyState,
    },
    memory: {
      heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
      rss: Math.round(memoryUsage.rss / 1024 / 1024),
    },
  };
}

router.get('/', (_req, res) => {
  try {
    const health = buildHealthPayload();
    const statusCode = health.database.connected ? 200 : 503;
    res.status(statusCode).json({ success: health.database.connected, data: health });
  } catch (_error) {
    res.status(503).json({ success: false, error: 'Health check failed' });
  }
});

router.get('/live', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'alive',
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
    },
  });
});

router.get('/ready', async (_req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  let storageStatus = { ok: false, provider: 'unknown' };

  try {
    const adapter = getStorageAdapter();
    storageStatus = await adapter.healthCheck();
  } catch (err) {
    storageStatus = { ok: false, error: err.message };
  }

  const workerStatus = getTaskReminderWorkerStatus();
  const ready = dbConnected && storageStatus.ok;

  res.status(ready ? 200 : 503).json({
    success: ready,
    data: {
      status: ready ? 'ready' : 'not-ready',
      timestamp: new Date().toISOString(),
      checks: {
        database: { ok: dbConnected, state: mongoose.connection.readyState },
        storage: storageStatus,
        taskReminderWorker: workerStatus,
      },
    },
  });
});

module.exports = router;
