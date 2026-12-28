const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const FileModel = require('../models/File');
const { getStorageAdapterForFile } = require('../services/storage');
const { GridFsStorageAdapter } = require('../services/storage/gridFsStorageAdapter');

async function migrateFile(file, { apply, source, target, update }) {
  const buffer = await source.getObject(file.storageKey);
  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
  if (buffer.length !== file.size || (file.checksumSha256 && checksum !== file.checksumSha256)) {
    throw new Error('Source file does not match its stored size or checksum');
  }
  if (!apply) return;

  const stored = await target.putObject({
    key: file.storageKey,
    buffer,
    contentType: file.mimeType,
    metadata: {
      organizationId: String(file.organizationId),
      uploadedBy: String(file.uploadedBy),
    },
  });
  try {
    const copy = await target.getObject(stored.key);
    if (!copy.equals(buffer)) throw new Error('GridFS copy failed verification');
  } catch (error) {
    try {
      await target.deleteObject(stored.key);
    } catch (cleanupError) {
      console.error('GridFS cleanup after verification failure also failed:', cleanupError.message);
    }
    throw error;
  }

  // An update error can be ambiguous, so retain the verified copy for recovery.
  const result = await update(stored.key, checksum);
  if (result.modifiedCount !== 1) {
    await target.deleteObject(stored.key);
    throw new Error('File record changed during migration');
  }
}

async function run() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--apply')) throw new Error('Only --apply is supported');
  const apply = args.includes('--apply');
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(process.env.MONGODB_URI);

  const target = new GridFsStorageAdapter();
  let checked = 0;
  let failed = 0;
  const files = FileModel.find({ storageProvider: { $in: ['local', 's3', null] } }).lean().cursor();
  for await (const file of files) {
    try {
      await migrateFile(file, {
        apply,
        source: getStorageAdapterForFile(file),
        target,
        update: (key, checksum) => FileModel.updateOne(
          { _id: file._id, storageProvider: file.storageProvider ?? null, storageKey: file.storageKey },
          { $set: { storageProvider: 'gridfs', storageKey: key, bucket: '', checksumSha256: checksum } },
        ),
      });
      checked += 1;
    } catch (error) {
      failed += 1;
      console.error(`File ${file._id} failed:`, error.message);
    }
  }
  console.log(`${apply ? 'Migrated' : 'Verified'}: ${checked}; failed: ${failed}. Original files were not deleted.`);
  if (failed) process.exitCode = 1;
}

if (require.main === module) {
  run()
    .catch((error) => {
      console.error('File migration failed:', error.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { migrateFile };
