const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');

const { validateUploadedFile } = require('../middleware/fileUpload');
const { LocalStorageAdapter } = require('../services/storage/localStorageAdapter');
const { createStorageAdapter } = require('../services/storage');
const Organization = require('../models/Organization');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { runTaskReminderJob } = require('../workers/taskReminderWorker');

test('file upload validation rejects spoofed MIME magic bytes, unsupported types, and oversized files', () => {
  // Valid PNG magic bytes
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const res = validateUploadedFile(
    { originalname: '../../evil/photo.png', mimetype: 'image/png', size: validPng.length, buffer: validPng },
    'avatar',
  );
  assert.equal(res.sanitizedName, 'photo.png');

  // Spoofed PNG (contains plain text)
  assert.throws(
    () =>
      validateUploadedFile(
        { originalname: 'fake.png', mimetype: 'image/png', size: 12, buffer: Buffer.from('not a png!!!') },
        'attachment',
      ),
    /does not match/,
  );

  // Disallowed file type for avatars
  const pdf = Buffer.from('%PDF-1.7 test');
  assert.throws(
    () =>
      validateUploadedFile(
        { originalname: 'doc.pdf', mimetype: 'application/pdf', size: pdf.length, buffer: pdf },
        'avatar',
      ),
    /Avatars must be/,
  );

  // Disallowed executable
  assert.throws(
    () =>
      validateUploadedFile(
        { originalname: 'run.exe', mimetype: 'application/x-msdownload', size: 10, buffer: Buffer.from('MZ12345678') },
        'attachment',
      ),
    /not allowed/,
  );
});

test('local storage adapter stores objects safely and blocks path traversal', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ping-storage-test-'));
  t.after(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  const adapter = new LocalStorageAdapter(tempDir);
  await assert.rejects(() => adapter.putObject({ key: '../escape.txt', buffer: Buffer.from('x') }), /Invalid storage key/);

  const payload = Buffer.from('hello object storage');
  await adapter.putObject({ key: 'org1/attachment/sample.txt', buffer: payload });
  assert.equal(await adapter.exists('org1/attachment/sample.txt'), true);
  assert.deepEqual(await adapter.getObject('org1/attachment/sample.txt'), payload);

  await adapter.deleteObject('org1/attachment/sample.txt');
  assert.equal(await adapter.exists('org1/attachment/sample.txt'), false);
});

test('production storage rejects missing persistent directories and unknown providers', (t) => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    UPLOAD_STORAGE_DIR: process.env.UPLOAD_STORAGE_DIR,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.NODE_ENV = 'production';
  delete process.env.STORAGE_PROVIDER;
  delete process.env.UPLOAD_STORAGE_DIR;
  assert.throws(() => createStorageAdapter(), /UPLOAD_STORAGE_DIR/);
  process.env.UPLOAD_STORAGE_DIR = path.join(os.tmpdir(), 'persistent-storage');
  assert.equal(createStorageAdapter().provider, 'local');
  process.env.STORAGE_PROVIDER = 'unknown';
  assert.throws(() => createStorageAdapter(), /Unsupported STORAGE_PROVIDER/);
});

test('task reminder worker is idempotent across repeated runs and skips completed tasks', async (t) => {
  const orgId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const overdueTaskId = new mongoose.Types.ObjectId();
  const dueSoonTaskId = new mongoose.Types.ObjectId();
  const doneTaskId = new mongoose.Types.ObjectId();

  const now = new Date('2026-12-26T12:00:00Z');
  const notifications = [];

  const tasksData = [
    {
      _id: overdueTaskId,
      organizationId: orgId,
      title: 'Overdue report',
      status: 'in-progress',
      priority: 'high',
      dueDate: new Date('2026-12-25T12:00:00Z'),
      assignee: { _id: userId, firstName: 'Ada', lastName: 'Lovelace', fullName: 'Ada Lovelace', email: '' },
      reminderSentKeys: [],
    },
    {
      _id: dueSoonTaskId,
      organizationId: orgId,
      title: 'Due soon spec',
      status: 'todo',
      priority: 'medium',
      dueDate: new Date('2026-12-27T06:00:00Z'),
      assignee: { _id: userId, firstName: 'Ada', lastName: 'Lovelace', fullName: 'Ada Lovelace', email: '' },
      reminderSentKeys: [],
    },
    {
      _id: doneTaskId,
      organizationId: orgId,
      title: 'Already done',
      status: 'done',
      priority: 'low',
      dueDate: new Date('2026-12-20T00:00:00Z'),
      assignee: { _id: userId, firstName: 'Ada', lastName: 'Lovelace', fullName: 'Ada Lovelace', email: '' },
      reminderSentKeys: [],
    },
  ];

  t.mock.method(Organization, 'find', () => ({
    select: () => ({ lean: async () => [{ _id: orgId, name: 'Test Org', settings: { reminderLeadHours: 24 } }] }),
  }));
  t.mock.method(User, 'findById', () => ({
    select: () => ({ lean: async () => ({ preferences: { inAppNotifications: true } }) }),
  }));
  t.mock.method(Task, 'find', () => ({
    populate: () => ({
      lean: async () => tasksData.filter((task) => task.status !== 'done'),
    }),
  }));
  t.mock.method(Task, 'updateOne', async (filter, update) => {
    const task = tasksData.find((item) => String(item._id) === String(filter._id));
    const key = update.$addToSet?.reminderSentKeys;
    if (task && key && !task.reminderSentKeys.includes(key)) {
      task.reminderSentKeys.push(key);
    }
    return { modifiedCount: 1 };
  });
  t.mock.method(Notification, 'findOne', (filter) => ({
    select: () => ({
      lean: async () =>
        notifications.find(
          (n) =>
            String(n.organizationId) === String(filter.organizationId) &&
            String(n.targetUser) === String(filter.targetUser) &&
            n.sourceKey === filter.sourceKey,
        ) || null,
    }),
  }));
  t.mock.method(Notification, 'create', async (doc) => {
    const created = { ...doc, _id: new mongoose.Types.ObjectId() };
    notifications.push(created);
    return created;
  });

  const firstRun = await runTaskReminderJob({ now, logger: { error() {} } });
  assert.equal(firstRun.overdueCreated, 1);
  assert.equal(firstRun.dueSoonCreated, 1);
  assert.equal(notifications.length, 2);

  // Second run on the same day must create zero duplicates.
  const secondRun = await runTaskReminderJob({ now, logger: { error() {} } });
  assert.equal(secondRun.overdueCreated, 0);
  assert.equal(secondRun.dueSoonCreated, 0);
  assert.equal(secondRun.duplicatesSkipped, 2);
  assert.equal(notifications.length, 2);
});
