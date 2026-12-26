/**
 * S3-compatible object storage adapter.
 * Loads @aws-sdk/client-s3 dynamically when STORAGE_PROVIDER=s3 so the app stays
 * lightweight when running with the local adapter.
 */
class S3StorageAdapter {
  constructor(config = {}) {
    this.provider = 's3';
    this.bucket = config.bucket || process.env.S3_BUCKET || '';
    this.region = config.region || process.env.S3_REGION || 'us-east-1';
    this.endpoint = config.endpoint || process.env.S3_ENDPOINT || undefined;

    if (!this.bucket) {
      throw new Error('S3_BUCKET must be configured when STORAGE_PROVIDER=s3');
    }

    let s3Sdk;
    try {
      s3Sdk = require('@aws-sdk/client-s3');
    } catch (_err) {
      throw new Error(
        'STORAGE_PROVIDER=s3 requires @aws-sdk/client-s3 to be installed in server/package.json',
      );
    }

    this.sdk = s3Sdk;
    this.client = config.client || new s3Sdk.S3Client({
      region: this.region,
      ...(this.endpoint ? { endpoint: this.endpoint, forcePathStyle: true } : {}),
    });
  }

  async putObject({ key, buffer, contentType, metadata }) {
    await this.client.send(
      new this.sdk.PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        Metadata: metadata,
      }),
    );
    return { provider: this.provider, bucket: this.bucket, key };
  }

  async getObject(key) {
    const response = await this.client.send(
      new this.sdk.GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    const chunks = [];
    for await (const chunk of response.Body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async deleteObject(key) {
    await this.client.send(
      new this.sdk.DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async exists(key) {
    try {
      await this.client.send(
        new this.sdk.HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return true;
    } catch (err) {
      if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') return false;
      throw err;
    }
  }

  async healthCheck() {
    await this.client.send(new this.sdk.HeadBucketCommand({ Bucket: this.bucket }));
    return { ok: true, provider: this.provider, bucket: this.bucket };
  }
}

module.exports = { S3StorageAdapter };
