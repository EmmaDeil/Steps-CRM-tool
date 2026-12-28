const { LocalStorageAdapter } = require('./localStorageAdapter');
const { S3StorageAdapter } = require('./s3StorageAdapter');
const { GridFsStorageAdapter } = require('./gridFsStorageAdapter');

let activeAdapter = null;

function createStorageAdapter() {
  const provider = String(process.env.STORAGE_PROVIDER || 'gridfs').trim().toLowerCase();
  if (provider !== 'gridfs') {
    throw new Error('STORAGE_PROVIDER must be gridfs or unset; legacy providers are read-only');
  }
  return new GridFsStorageAdapter();
}

function getStorageAdapterForFile(file) {
  if (activeAdapter && activeAdapter.provider === file.storageProvider) return activeAdapter;
  switch (file.storageProvider || 'local') {
    case 'gridfs': return getStorageAdapter();
    case 'local': return new LocalStorageAdapter(process.env.UPLOAD_STORAGE_DIR);
    case 's3': return new S3StorageAdapter({ bucket: file.bucket });
    default: throw new Error(`Unsupported file storage provider: ${file.storageProvider}`);
  }
}

function getStorageAdapter() {
  if (!activeAdapter) {
    activeAdapter = createStorageAdapter();
  }
  return activeAdapter;
}

function setStorageAdapter(adapter) {
  activeAdapter = adapter;
}

module.exports = {
  createStorageAdapter,
  getStorageAdapter,
  getStorageAdapterForFile,
  setStorageAdapter,
};
