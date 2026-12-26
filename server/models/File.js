const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'File must belong to an organization'],
      index: true,
    },
    storageProvider: {
      type: String,
      enum: ['local', 's3'],
      default: 'local',
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
    },
    bucket: {
      type: String,
      default: '',
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
    checksumSha256: {
      type: String,
      default: '',
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    fileType: {
      type: String,
      enum: ['avatar', 'attachment', 'document'],
      default: 'attachment',
    },
    relatedTaskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    relatedProjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

fileSchema.index({ organizationId: 1, fileType: 1, createdAt: -1 });
fileSchema.index({ organizationId: 1, uploadedBy: 1 });

module.exports = mongoose.model('File', fileSchema);
