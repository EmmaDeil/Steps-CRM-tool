const fs = require('fs/promises');
const path = require('path');

class LocalStorageAdapter {
  constructor(baseDir) {
    this.provider = 'local';
    this.bucket = '';
    this.baseDir = path.resolve(baseDir || path.join(__dirname, '../../storage/objects'));
  }

  resolveSafePath(storageKey) {
    const normalizedKey = String(storageKey || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalizedKey || normalizedKey.includes('..') || normalizedKey.includes('\0')) {
      throw new Error('Invalid storage key');
    }
    const targetPath = path.resolve(this.baseDir, normalizedKey);
    if (!targetPath.startsWith(this.baseDir + path.sep) && targetPath !== this.baseDir) {
      throw new Error('Storage key resolves outside base directory');
    }
    return targetPath;
  }

  async putObject({ key, buffer }) {
    const targetPath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
    return { provider: this.provider, bucket: '', key };
  }

  async getObject(key) {
    const targetPath = this.resolveSafePath(key);
    return fs.readFile(targetPath);
  }

  async deleteObject(key) {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.unlink(targetPath);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }

  async exists(key) {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }

  async healthCheck() {
    await fs.mkdir(this.baseDir, { recursive: true });
    return { ok: true, provider: this.provider };
  }
}

module.exports = { LocalStorageAdapter };
