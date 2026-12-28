const mongoose = require('mongoose');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

class GridFsStorageAdapter {
  constructor(connection = mongoose.connection) {
    this.provider = 'gridfs';
    this.connection = connection;
  }

  getBucket() {
    if (this.connection.readyState !== 1 || !this.connection.db) {
      throw new Error('MongoDB is not connected');
    }
    return new mongoose.mongo.GridFSBucket(this.connection.db, { bucketName: 'uploadedFiles' });
  }

  objectId(key) {
    if (!mongoose.isValidObjectId(key)) throw new Error('Invalid GridFS storage key');
    return new mongoose.Types.ObjectId(key);
  }

  async putObject({ key, buffer, contentType, metadata }) {
    const stream = this.getBucket().openUploadStream(key, { metadata: { ...metadata, contentType } });
    await pipeline(Readable.from(buffer), stream);
    return { provider: this.provider, bucket: '', key: String(stream.id) };
  }

  async getObject(key) {
    const chunks = [];
    for await (const chunk of this.getBucket().openDownloadStream(this.objectId(key))) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async deleteObject(key) {
    await this.getBucket().delete(this.objectId(key));
  }

  async healthCheck() {
    this.getBucket();
    await this.connection.db.admin().ping();
    return { ok: true, provider: this.provider };
  }
}

module.exports = { GridFsStorageAdapter };
