const mongoose = require('mongoose');
const crypto = require('crypto');

const inviteSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ['admin', 'manager', 'member'],
      default: 'member',
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    tokenPrefix: {
      type: String,
      required: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

inviteSchema.index({ organizationId: 1, email: 1, revokedAt: 1, acceptedAt: 1 });
inviteSchema.index({ organizationId: 1, createdAt: -1 });

inviteSchema.statics.hashToken = function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
};

inviteSchema.statics.generateTokenPair = function generateTokenPair() {
  const rawToken = crypto.randomBytes(24).toString('hex');
  return {
    rawToken,
    tokenHash: this.hashToken(rawToken),
    tokenPrefix: rawToken.slice(0, 8),
  };
};

module.exports = mongoose.model('Invite', inviteSchema);
