const express = require('express');
const crypto = require('crypto');
const FileModel = require('../models/File');
const Task = require('../models/Task');
const { authMiddleware } = require('../middleware/auth');
const {
  requireOrganization,
  scopeQuery,
  assertSameOrganization,
  toIdString,
} = require('../middleware/tenantScope');
const { uploadSingleFile, validateUploadedFile } = require('../middleware/fileUpload');
const { mongoIdParam, validateRequest } = require('../middleware/tasksValidation');
const { getStorageAdapter, getStorageAdapterForFile } = require('../services/storage');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.use(authMiddleware, requireOrganization);

function serializeFile(file) {
  return {
    id: toIdString(file._id),
    _id: toIdString(file._id),
    storageProvider: file.storageProvider,
    originalName: file.originalName,
    mimeType: file.mimeType,
    size: file.size,
    fileType: file.fileType,
    uploadedBy: file.uploadedBy,
    relatedTaskId: file.relatedTaskId || null,
    relatedProjectId: file.relatedProjectId || null,
    url: `/api/files/${file._id}`,
    createdAt: file.createdAt,
  };
}

// POST /api/files/upload
router.post(
  '/upload',
  (req, res, next) => {
    uploadSingleFile(req, res, (err) => {
      if (err) return next(err);
      next();
    });
  },
  asyncHandler(async (req, res) => {
    const fileType = ['avatar', 'attachment', 'document'].includes(req.body?.fileType)
      ? req.body.fileType
      : 'attachment';

    const { sanitizedName, mimeType } = validateUploadedFile(req.file, fileType);
    const checksumSha256 = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
    const uniqueId = crypto.randomBytes(12).toString('hex');
    const storageKey = `${req.organizationIdStr}/${fileType}/${Date.now()}-${uniqueId}-${sanitizedName}`;

    let relatedTaskId = null;
    if (req.body?.taskId && /^[0-9a-fA-F]{24}$/.test(String(req.body.taskId))) {
      const task = await Task.findById(req.body.taskId).select('_id organizationId').lean();
      assertSameOrganization(req, task, 'Task');
      relatedTaskId = task._id;
    }

    const adapter = getStorageAdapter();
    const stored = await adapter.putObject({
      key: storageKey,
      buffer: req.file.buffer,
      contentType: mimeType,
      metadata: {
        organizationId: req.organizationIdStr,
        uploadedBy: toIdString(req.user._id),
      },
    });

    let fileDoc;
    try {
      fileDoc = await FileModel.create({
        organizationId: req.organizationId,
        storageProvider: stored.provider || adapter.provider,
        storageKey: stored.key || storageKey,
        bucket: stored.bucket || '',
        originalName: sanitizedName,
        mimeType,
        size: req.file.size,
        checksumSha256,
        uploadedBy: req.user._id,
        fileType,
        relatedTaskId,
      });
    } catch (err) {
      try {
        await adapter.deleteObject(stored.key || storageKey);
      } catch (cleanupError) {
        console.error('Failed to clean up uploaded file after metadata creation failed:', cleanupError);
      }
      throw err;
    }

    res.status(201).json({ success: true, data: serializeFile(fileDoc) });
  }),
);

// GET /api/files
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = scopeQuery(req);
    if (req.query.fileType && ['avatar', 'attachment', 'document'].includes(String(req.query.fileType))) {
      filter.fileType = String(req.query.fileType);
    }

    const files = await FileModel.find(filter)
      .populate('uploadedBy', 'firstName lastName fullName email')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: files.map(serializeFile) });
  }),
);

// GET /api/files/metadata/:id
router.get(
  '/metadata/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const file = await FileModel.findById(req.params.id)
      .populate('uploadedBy', 'firstName lastName fullName email')
      .lean();
    assertSameOrganization(req, file, 'File');
    res.json({ success: true, data: serializeFile(file) });
  }),
);

// GET /api/files/:id
router.get(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const file = await FileModel.findById(req.params.id).lean();
    assertSameOrganization(req, file, 'File');

    const adapter = getStorageAdapterForFile(file);
    let buffer;
    try {
      buffer = await adapter.getObject(file.storageKey);
    } catch (err) {
      if (err.code === 'ENOENT' || err.message?.startsWith('FileNotFound:')) {
        throw new AppError('Stored file object could not be retrieved', 404, 'FILE_MISSING');
      }
      throw err;
    }

    const isSafeInline = String(file.mimeType).startsWith('image/') || file.mimeType === 'application/pdf';
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(buffer.length),
      'Content-Disposition': `${isSafeInline ? 'inline' : 'attachment'}; filename="${file.originalName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
    });
    res.send(buffer);
  }),
);

// DELETE /api/files/:id
router.delete(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const file = await FileModel.findById(req.params.id);
    assertSameOrganization(req, file, 'File');

    const canDelete =
      toIdString(file.uploadedBy) === toIdString(req.user._id) ||
      req.organizationRole === 'admin';
    if (!canDelete) {
      throw new AppError('Not authorized to delete this file', 403, 'FORBIDDEN');
    }

    const adapter = getStorageAdapterForFile(file);
    await adapter.deleteObject(file.storageKey);

    await Task.updateMany(
      scopeQuery(req, { 'attachments.fileId': file._id }),
      { $pull: { attachments: { fileId: file._id } } },
    );
    await file.deleteOne();

    res.json({ success: true, message: 'File deleted successfully' });
  }),
);

router.use(errorHandler);

module.exports = router;
