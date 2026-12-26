const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const Organization = require('../models/Organization');
const User = require('../models/User');
const { generateToken } = require('../middleware/auth');
const { validatePassword } = require('../utils/passwordValidator');
const { orgRegisterRules } = require('../middleware/tasksValidation');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');
const { serializeOrg, serializeWorkspaceUser } = require('../middleware/tenantScope');
const { sendWelcomeEmail } = require('../services/email/taskEmailService');

const router = express.Router();

const workspaceAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts. Please try again later.' },
  validate: { trustProxy: false, xForwardedForHeader: false },
});

const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

function splitName({ firstName, lastName, name }) {
  const f = String(firstName || '').trim();
  const l = String(lastName || '').trim();
  if (f && l) return { firstName: f, lastName: l };

  const combined = String(name || `${f} ${l}`).trim();
  if (!combined) return { firstName: '', lastName: '' };

  const parts = combined.split(/\s+/);
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' ') || parts[0],
  };
}

function buildTasksModulePermission(orgRole) {
  const accessLevel =
    orgRole === 'admin' ? 'manage' : orgRole === 'manager' ? 'edit' : 'view';
  return {
    moduleId: 16,
    moduleName: 'Tasks',
    access: true,
    accessLevel,
    actions: {
      view: true,
      create: orgRole === 'admin' || orgRole === 'manager',
      edit: orgRole === 'admin' || orgRole === 'manager',
      delete: orgRole === 'admin',
      approve: orgRole === 'admin',
      export: orgRole === 'admin',
    },
  };
}

// POST /api/auth/organization/register
// Creates an isolated Organization + org-scoped admin user (never global CRM Admin).
router.post(
  '/organization/register',
  workspaceAuthLimiter,
  orgRegisterRules,
  asyncHandler(async (req, res) => {
    const organizationName = String(req.body.organizationName).trim();
    const domain = String(req.body.domain).trim().toLowerCase();
    const email = String(req.body.email).trim().toLowerCase();
    const password = String(req.body.password);
    const plan = req.body.plan || 'free';
    const { firstName, lastName } = splitName(req.body);

    if (!firstName || !lastName) {
      throw new AppError('First and last name are required', 400, 'VALIDATION_ERROR');
    }

    const pwResult = await validatePassword(password);
    if (!pwResult.valid) {
      throw new AppError(pwResult.error, 400, 'WEAK_PASSWORD');
    }

    const [existingOrg, existingUser] = await Promise.all([
      Organization.findOne({ domain }).select('_id').lean(),
      User.findOne({ email }).select('_id').lean(),
    ]);

    if (existingOrg) {
      throw new AppError('Organization domain is already unavailable', 409, 'DOMAIN_TAKEN');
    }
    if (existingUser) {
      throw new AppError('Unable to create account with the provided details', 409, 'ACCOUNT_EXISTS');
    }

    const organization = await Organization.create({
      name: organizationName,
      domain,
      plan,
      isActive: true,
    });

    let user;
    try {
      user = await User.create({
        firstName,
        lastName,
        email,
        password,
        role: 'user',
        organizationId: organization._id,
        organizationRole: 'admin',
        status: 'Active',
        isEmailVerified: true,
        permissions: {
          modules: [buildTasksModulePermission('admin')],
        },
      });
    } catch (err) {
      await Organization.deleteOne({ _id: organization._id }).catch(() => {});
      throw err;
    }

    await Organization.updateOne(
      { _id: organization._id },
      { $set: { createdBy: user._id } },
    );

    const token = generateToken(user._id, user.role);
    res.cookie('authToken', token, authCookieOptions);

    sendWelcomeEmail({
      email: user.email,
      name: user.fullName || firstName,
      organizationName: organization.name,
    }).catch((error) => console.error('Welcome email failed:', error.message));

    const serializedUser = {
      ...serializeWorkspaceUser(user),
      role: user.role,
      organizationRole: 'admin',
      permissions: user.permissions,
      organization: serializeOrg(organization),
    };

    res.status(201).json({
      success: true,
      data: {
        user: serializedUser,
        organization: serializeOrg(organization),
        token,
      },
    });
  }),
);

// GET /api/auth/reset-password/validate/:token
router.get(
  '/reset-password/validate/:token',
  workspaceAuthLimiter,
  asyncHandler(async (req, res) => {
    const rawToken = String(req.params.token || '').trim();
    if (rawToken.length < 16) {
      throw new AppError('Invalid or expired reset token', 400, 'INVALID_TOKEN');
    }

    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    })
      .select('_id')
      .lean();

    if (!user) {
      throw new AppError('Invalid or expired reset token', 400, 'INVALID_TOKEN');
    }

    res.json({ success: true, valid: true, message: 'Token is valid' });
  }),
);

router.use(errorHandler);

module.exports = router;
module.exports.buildTasksModulePermission = buildTasksModulePermission;
module.exports.splitName = splitName;
