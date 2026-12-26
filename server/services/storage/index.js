const { LocalStorageAdapter } = require('./localStorageAdapter');
const { S3StorageAdapter } = require('./s3StorageAdapter');

let activeAdapter = null;

function createStorageAdapter() {
  const provider = String(process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase();
  if (provider === 's3') {
    return new S3StorageAdapter();
  }
  if (provider !== 'local') {
    throw new Error(`Unsupported STORAGE_PROVIDER: ${provider}`);
  }
  if (process.env.NODE_ENV === 'production' && !process.env.UPLOAD_STORAGE_DIR) {
    throw new Error('UPLOAD_STORAGE_DIR must point to persistent storage in production');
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
