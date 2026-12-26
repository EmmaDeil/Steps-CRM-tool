const multer = require('multer');
const path = require('path');
const { AppError } = require('./errorHandler');

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_FILE_SIZE_BYTES = Number(process.env.TASK_MAX_FILE_SIZE_BYTES) || DEFAULT_MAX_BYTES;

const IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
]);

const ATTACHMENT_MIMES = new Set([
  ...IMAGE_MIMES,
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
]);

const EXTENSION_ALLOWLIST = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.pdf', '.txt', '.csv', '.json',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip',
]);

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

function sanitizeFilename(originalName) {
  const base = path.basename(String(originalName || 'file'));
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
  return cleaned || 'file';
}

function hasMagicSignature(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    // Allow very small plain-text/csv/json payloads.
    return mimeType === 'text/plain' || mimeType === 'text/csv' || mimeType === 'application/json';
  }

  switch (mimeType) {
    case 'image/png':
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case 'image/jpeg':
    case 'image/jpg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/gif':
      return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    case 'application/zip':
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return buffer[0] === 0x50 && buffer[1] === 0x4b;
    default:
      // Legacy Office & text formats pass extension + MIME allowlist check.
      return true;
  }
}

function validateUploadedFile(file, fileType = 'attachment') {
  if (!file) {
    throw new AppError('No file uploaded', 400, 'FILE_REQUIRED');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new AppError(
      `File size exceeds the ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))}MB limit`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  const mime = String(file.mimetype || '').toLowerCase();
  const ext = path.extname(String(file.originalname || '')).toLowerCase();

  if (fileType === 'avatar') {
    if (!IMAGE_MIMES.has(mime) || !IMAGE_EXTENSIONS.has(ext)) {
      throw new AppError('Avatars must be PNG, JPEG, GIF, or WebP images', 400, 'INVALID_FILE_TYPE');
    }
  } else if (!ATTACHMENT_MIMES.has(mime) || !EXTENSION_ALLOWLIST.has(ext)) {
    throw new AppError(`File type "${mime || ext || 'unknown'}" is not allowed`, 400, 'INVALID_FILE_TYPE');
  }

  if (!hasMagicSignature(file.buffer, mime)) {
    throw new AppError('File content does not match the declared file type', 400, 'INVALID_FILE_SIGNATURE');
  }

  return {
    sanitizedName: sanitizeFilename(file.originalname),
    extension: ext,
    mimeType: mime,
  };
}

const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    if (!ATTACHMENT_MIMES.has(mime) || !EXTENSION_ALLOWLIST.has(ext)) {
      return cb(new AppError(`File type "${mime || ext || 'unknown'}" is not allowed`, 400, 'INVALID_FILE_TYPE'));
    }
    cb(null, true);
  },
}).single('file');

module.exports = {
  MAX_FILE_SIZE_BYTES,
  IMAGE_MIMES,
  ATTACHMENT_MIMES,
  sanitizeFilename,
  hasMagicSignature,
  validateUploadedFile,
  uploadSingleFile,
};
