const mongoose = require('mongoose');

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Organization name is required'],
      trim: true,
      maxlength: 120,
    },
    domain: {
      type: String,
      required: [true, 'Organization domain is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
      match: [/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/, 'Invalid organization domain format'],
    },
    plan: {
      type: String,
      enum: ['free', 'pro', 'enterprise'],
      default: 'free',
    },
    settings: {
      allowInvites: {
        type: Boolean,
        default: true,
      },
      defaultTaskStatus: {
        type: String,
        enum: ['todo', 'in-progress', 'review', 'done'],
        default: 'todo',
      },
      reminderLeadHours: {
        type: Number,
        min: 1,
        max: 168,
        default: 24,
      },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

organizationSchema.index({ isActive: 1, name: 1 });

module.exports = mongoose.model('Organization', organizationSchema);
