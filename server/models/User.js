const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: true,
    trim: true,
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
  },
  fullName: {
    type: String,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    select: false, // Don't include password in queries by default
  },
  role: {
    type: String,
    enum: ['Admin', 'Security Admin', 'Security Analyst', 'Editor', 'Viewer', 'user'],
    default: 'user',
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    default: null,
    index: true,
  },
  // Tenant-scoped role for the Tasks workspace so org-admins never gain global CRM Admin rights.
  organizationRole: {
    type: String,
    enum: ['admin', 'manager', 'member'],
    default: null,
  },
  status: {
    type: String,
    enum: ['Active', 'Inactive', 'Pending'],
    default: 'Pending',
  },
  // Independent of roles and module permissions; managed only by the admin endpoint.
  attendanceRegularizationReviewer: { type: Boolean, default: false },
  permissions: {
    modules: [{
      moduleId: Number,
      moduleName: String,
      access: {
        type: Boolean,
        default: false,
      }
    }],
    userManagement: {
      viewUsers: { type: Boolean },
      editUsers: { type: Boolean },
      inviteUsers: { type: Boolean },
    },
    billingFinance: {
      viewInvoices: { type: Boolean },
      manageSubscription: { type: Boolean },
    },
    systemSettings: {
      globalConfiguration: { type: Boolean },
    },
    security: {
      viewLogs: { type: Boolean },
      exportLogs: { type: Boolean },
      manageSettings: { type: Boolean },
      manageNotifications: { type: Boolean },
      viewAnalytics: { type: Boolean },
      manageSessions: { type: Boolean },
      generateReports: { type: Boolean },
    },
  },
  resetPasswordToken: String,
  resetPasswordExpires: Date,
  mustChangePassword: {
    type: Boolean,
    default: false,
  },
  tempPasswordExpires: {
    type: Date,
    default: null,
    select: false,
  },
  failedLoginAttempts: {
    type: Number,
    default: 0,
    select: false,
  },
  lockUntil: {
    type: Date,
    default: null,
    select: false,
  },
  isEmailVerified: {
    type: Boolean,
    default: false,
  },
  emailVerificationToken: String,
  emailVerificationExpires: Date,
  lastLogin: Date,
  lastLoginIP: {
    type: String,
    default: null,
  },
  invitedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  invitedAt: Date,
  profilePicture: {
    type: String,
    default: null,
  },
  phoneNumber: {
    type: String,
    default: null,
  },
  department: {
    type: String,
    default: null,
  },
  jobTitle: {
    type: String,
    default: null,
  },
  bio: {
    type: String,
    default: null,
  },
  employeeRef: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    default: null,
  },
  mfaEnabled: {
    type: Boolean,
    default: false,
  },
  mfaSecret: {
    type: String,
    select: false,
  },
  mfaBackupCodes: {
    type: [String],
    select: false,
  },
  mfaVerifiedAt: Date,
  // Temporary OTP for email/SMS MFA
  otpCode: {
    type: String,
    select: false,
  },
  otpExpires: {
    type: Date,
    select: false,
  },
  otpMethod: {
    type: String,
    enum: ['email', 'sms'],
    select: false,
  },
  preferences: {
    theme: {
      type: String,
      enum: ['system', 'light', 'dark'],
      default: 'system',
    },
    language: {
      type: String,
      default: 'en',
    },
    // Unset means "follow the organization default" from System Settings.
    timezone: {
      type: String,
    },
    dateFormat: {
      type: String,
    },
    currency: {
      type: String,
      default: 'NGN',
    },
    emailNotifications: {
      type: Boolean,
      default: true,
    },
    inAppNotifications: {
      type: Boolean,
      default: true,
    },
    weeklyDigest: {
      type: Boolean,
      default: false,
    },
  },
}, {
  timestamps: true,
});

// Index for faster queries
userSchema.index({ email: 1, status: 1 });
userSchema.index({ role: 1 });
userSchema.index({ organizationId: 1, status: 1 });
userSchema.index({ organizationId: 1, organizationRole: 1 });

// Pre-save middleware to hash password and set fullName
userSchema.pre('save', async function () {
  // Set fullName from firstName and lastName
  if (this.firstName && this.lastName) {
    this.fullName = `${this.firstName} ${this.lastName}`;
  }

  // Hash password if it's modified
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

// Method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method to generate password reset token
userSchema.methods.generateResetToken = function () {
  const token = crypto.randomBytes(32).toString('hex');
  this.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
  this.resetPasswordExpires = Date.now() + 3600000; // 1 hour
  return token;
};

module.exports = mongoose.model('User', userSchema);
