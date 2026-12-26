const { LocalStorageAdapter } = require('./localStorageAdapter');
const { S3StorageAdapter } = require('./s3StorageAdapter');

let activeAdapter = null;

function createStorageAdapter() {
  const provider = String(process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase();
  if (provider === 's3') {
    return new S3StorageAdapter();
  }
  return new LocalStorageAdapter(process.env.UPLOAD_STORAGE_DIR);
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
  setStorageAdapter,
};
