const mongoose = require('mongoose');
const Organization = require('../models/Organization');
const SystemSettings = require('../models/SystemSettings');
const User = require('../models/User');
const { AppError } = require('./errorHandler');

const DEFAULT_ORG_DOMAIN = 'default-workspace';

const normalizeRoleKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const resolveEffectiveOrgRole = (user) => {
  const explicit = String(user?.organizationRole || '').trim().toLowerCase();
  if (['admin', 'manager', 'member'].includes(explicit)) {
    return explicit;
  }

  const crmRole = normalizeRoleKey(user?.role);
  if (crmRole === 'admin' || crmRole === 'securityadmin') return 'admin';
  if (crmRole === 'editor') return 'manager';
  return 'member';
};

const toIdString = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value._id) return String(value._id);
  return String(value);
};

let defaultOrgPromise = null;

async function getOrCreateDefaultOrganization() {
  if (!defaultOrgPromise) {
    defaultOrgPromise = (async () => {
      let org = await Organization.findOne({ isDefault: true });
      if (org) return org;

      org = await Organization.findOne({ domain: DEFAULT_ORG_DOMAIN });
      if (org) return org;

      let companyName = 'Default Workspace';
      try {
        const settings = await SystemSettings.findOne().select('companyName').lean();
        if (settings?.companyName && String(settings.companyName).trim()) {
          companyName = String(settings.companyName).trim();
        }
      } catch (_err) {
        // Fall back to default label if settings lookup is unavailable.
      }

      try {
        org = await Organization.create({
          name: companyName,
          domain: DEFAULT_ORG_DOMAIN,
          plan: 'enterprise',
          isDefault: true,
          isActive: true,
        });
        return org;
      } catch (err) {
        if (err?.code === 11000) {
          return Organization.findOne({ domain: DEFAULT_ORG_DOMAIN });
        }
        throw err;
      }
    })().finally(() => {
      defaultOrgPromise = null;
    });
  }

  return defaultOrgPromise;
}

async function ensureUserOrganization(user) {
  if (!user) return null;

  if (user.organizationId) {
    const existingOrg =
      typeof user.organizationId === 'object' && user.organizationId.name
        ? user.organizationId
        : await Organization.findById(user.organizationId);
    if (existingOrg) return existingOrg;
  }

  const defaultOrg = await getOrCreateDefaultOrganization();
  if (!defaultOrg) return null;

  await User.findByIdAndUpdate(user._id, {
    $set: { organizationId: defaultOrg._id },
  });
  user.organizationId = defaultOrg._id;
  return defaultOrg;
}

const requireOrganization = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    const organization = await ensureUserOrganization(req.user);
    if (!organization) {
      return next(new AppError('Organization context is unavailable', 403, 'ORGANIZATION_REQUIRED'));
    }

    if (organization.isActive === false) {
      return next(new AppError('Organization is inactive', 403, 'ORGANIZATION_INACTIVE'));
    }

    const orgId = toIdString(organization._id);

    // Reject explicit cross-tenant tampering in params, query, or body.
    const candidateOrgIds = [
      req.params?.organizationId,
      req.query?.organizationId,
      req.body?.organizationId,
    ].filter((val) => val !== undefined && val !== null && val !== '');

    for (const candidate of candidateOrgIds) {
      if (String(candidate) !== orgId) {
        return next(new AppError('Not authorized to access this organization', 403, 'TENANT_FORBIDDEN'));
      }
    }

    req.organization = organization;
    req.organizationId = organization._id;
    req.organizationIdStr = orgId;
    req.organizationRole = resolveEffectiveOrgRole(req.user);
    next();
  } catch (err) {
    next(err);
  }
};

const requireOrgRole = (...allowedRoles) => {
  const allowed = allowedRoles.map((r) => String(r).toLowerCase());
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    const role = req.organizationRole || resolveEffectiveOrgRole(req.user);
    if (!allowed.includes(role)) {
      return next(
        new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN'),
      );
    }

    next();
  };
};

const scopeQuery = (req, filter = {}) => ({
  ...filter,
  organizationId: req.organizationId,
});

const scopeWorkspaceUsers = (req, filter = {}) => ({
  ...filter,
  organizationId: req.organization?.isDefault
    ? { $in: [req.organizationId, null] }
    : req.organizationId,
});

const assertSameOrganization = (req, resource, resourceLabel = 'Resource') => {
  if (!resource) {
    throw new AppError(`${resourceLabel} not found`, 404, 'NOT_FOUND');
  }

  const resourceOrgId = toIdString(resource.organizationId);
  const userOrgId = toIdString(req.organizationId);
  if (!resourceOrgId || resourceOrgId !== userOrgId) {
    // Return 404 instead of 403 on cross-tenant single-resource lookups to prevent ID probing.
    throw new AppError(`${resourceLabel} not found`, 404, 'NOT_FOUND');
  }
};

const isValidObjectId = (value) => mongoose.Types.ObjectId.isValid(String(value || ''));

const serializeOrg = (org) => {
  if (!org) return null;
  return {
    id: toIdString(org._id || org.id),
    _id: toIdString(org._id || org.id),
    name: org.name,
    domain: org.domain,
    plan: org.plan || 'free',
    settings: {
      defaultTaskStatus: org.settings?.defaultTaskStatus || 'todo',
      reminderLeadHours: org.settings?.reminderLeadHours ?? 24,
    },
    isActive: org.isActive !== false,
    isDefault: Boolean(org.isDefault),
  };
};

const serializeWorkspaceUser = (user) => {
  if (!user) return null;
  const fullName =
    user.fullName ||
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    user.email;
  return {
    id: toIdString(user._id || user.id),
    _id: toIdString(user._id || user.id),
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    fullName,
    name: fullName,
    email: user.email,
    role: resolveEffectiveOrgRole(user),
    crmRole: user.role,
    status: user.status,
    isActive: user.status === 'Active',
    department: user.department || '',
    jobTitle: user.jobTitle || '',
    bio: user.bio || '',
    phoneNumber: user.phoneNumber || '',
    avatar: user.profilePicture || null,
    profilePicture: user.profilePicture || null,
    organizationId: toIdString(user.organizationId),
  };
};

module.exports = {
  DEFAULT_ORG_DOMAIN,
  resolveEffectiveOrgRole,
  toIdString,
  getOrCreateDefaultOrganization,
  ensureUserOrganization,
  requireOrganization,
  requireOrgRole,
  scopeQuery,
  scopeWorkspaceUsers,
  assertSameOrganization,
  isValidObjectId,
  serializeOrg,
  serializeWorkspaceUser,
};
