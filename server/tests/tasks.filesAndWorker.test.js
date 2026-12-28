const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const { Readable, Writable } = require('node:stream');

const { validateUploadedFile } = require('../middleware/fileUpload');
const { LocalStorageAdapter } = require('../services/storage/localStorageAdapter');
const { GridFsStorageAdapter } = require('../services/storage/gridFsStorageAdapter');
const { createStorageAdapter, getStorageAdapterForFile } = require('../services/storage');
const { migrateFile } = require('../scripts/migrate-files-to-gridfs');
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

test('new uploads use GridFS while legacy local files remain readable', (t) => {
  const previous = process.env.STORAGE_PROVIDER;
  t.after(() => {
    if (previous === undefined) delete process.env.STORAGE_PROVIDER;
    else process.env.STORAGE_PROVIDER = previous;
  });
  delete process.env.STORAGE_PROVIDER;
  assert.equal(createStorageAdapter().provider, 'gridfs');
  assert.equal(getStorageAdapterForFile({ storageProvider: 'local' }).provider, 'local');
  assert.equal(getStorageAdapterForFile({}).provider, 'local');
  process.env.STORAGE_PROVIDER = 'local';
  assert.throws(() => createStorageAdapter(), /must be gridfs or unset/);
});

test('GridFS adapter uploads, retrieves, and deletes by stored id', async (t) => {
  const adapter = new GridFsStorageAdapter();
  const id = new mongoose.Types.ObjectId();
  const payload = Buffer.from('file contents');
  let uploaded = Buffer.alloc(0);
  let deleted;
  t.mock.method(adapter, 'getBucket', () => ({
    openUploadStream(name, options) {
      assert.equal(name, 'org/file.txt');
      assert.equal(options.metadata.contentType, 'text/plain');
      const stream = new Writable({
        write(chunk, _encoding, callback) {
          uploaded = Buffer.concat([uploaded, chunk]);
          callback();
        },
      });
      stream.id = id;
      return stream;
    },
    openDownloadStream(objectId) {
      assert.equal(String(objectId), String(id));
      return Readable.from([payload]);
    },
    async delete(objectId) { deleted = String(objectId); },
  }));
  const stored = await adapter.putObject({ key: 'org/file.txt', buffer: payload, contentType: 'text/plain' });
  assert.equal(stored.key, String(id));
  assert.deepEqual(uploaded, payload);
  assert.deepEqual(await adapter.getObject(stored.key), payload);
  await adapter.deleteObject(stored.key);
  assert.equal(deleted, String(id));
  await assert.rejects(() => adapter.getObject('invalid'), /Invalid GridFS/);
});

test('migration verifies the source and GridFS copy before updating metadata', async () => {
  const data = Buffer.from('existing file');
  const file = {
    storageKey: 'org/file.txt',
    size: data.length,
    mimeType: 'text/plain',
    organizationId: 'org',
    uploadedBy: 'user',
  };
  const source = { async getObject() { return data; } };
  let updates = 0;
  const deleted = [];
  const target = {
    async putObject() { return { key: 'copy-id' }; },
    async getObject() { return data; },
    async deleteObject(key) { deleted.push(key); },
  };
  const update = async (key, checksum) => {
    assert.equal(key, 'copy-id');
    assert.equal(checksum.length, 64);
    updates += 1;
    return { modifiedCount: 1 };
  };
  await migrateFile(file, { apply: false, source, target, update });
  assert.equal(updates, 0);
  await migrateFile(file, { apply: true, source, target, update });
  assert.equal(updates, 1);
  await assert.rejects(
    () => migrateFile({ ...file, checksumSha256: 'wrong' }, { apply: true, source, target, update }),
    /does not match/,
  );
  await assert.rejects(
    () => migrateFile(file, {
      apply: true, source, target: { ...target, async getObject() { return Buffer.from('wrong'); } }, update,
    }),
    /failed verification/,
  );
  await assert.rejects(
    () => migrateFile(file, { apply: true, source, target, update: async () => ({ modifiedCount: 0 }) }),
    /changed during migration/,
  );
  await assert.rejects(
    () => migrateFile(file, { apply: true, source, target, update: async () => { throw new Error('update uncertain'); } }),
    /update uncertain/,
  );
  assert.deepEqual(deleted, ['copy-id', 'copy-id']);
  assert.equal(updates, 1);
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
