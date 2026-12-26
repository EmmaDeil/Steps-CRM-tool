const express = require('express');
const Organization = require('../models/Organization');
const User = require('../models/User');
const Task = require('../models/Task');
const { authMiddleware } = require('../middleware/auth');
const {
  requireOrganization,
  requireOrgRole,
  scopeQuery,
  serializeOrg,
  serializeWorkspaceUser,
} = require('../middleware/tenantScope');
const { mongoIdParam, validateRequest, orgUpdateRules } = require('../middleware/tasksValidation');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.use(authMiddleware, requireOrganization);

function buildOrgUpdatePayload(body) {
  const update = {};
  if (typeof body.name === 'string' && body.name.trim()) {
    update.name = body.name.trim();
  }
  if (body.settings && typeof body.settings === 'object') {
    if (body.settings.defaultTaskStatus) {
      update['settings.defaultTaskStatus'] = body.settings.defaultTaskStatus;
    }
    if (body.settings.reminderLeadHours !== undefined) {
      update['settings.reminderLeadHours'] = Number(body.settings.reminderLeadHours);
    }
  }
  return update;
}

// GET /api/organizations/current
router.get(
  '/current',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: serializeOrg(req.organization),
    });
  }),
);

// PUT /api/organizations/current
router.put(
  '/current',
  requireOrgRole('admin'),
  orgUpdateRules,
  asyncHandler(async (req, res) => {
    const update = buildOrgUpdatePayload(req.body);
    if (Object.keys(update).length === 0) {
      return res.json({ success: true, data: serializeOrg(req.organization) });
    }

    const updated = await Organization.findByIdAndUpdate(
      req.organizationId,
      { $set: update },
      { new: true, runValidators: true },
    );

    if (!updated) {
      throw new AppError('Organization not found', 404, 'NOT_FOUND');
    }

    res.json({
      success: true,
      data: serializeOrg(updated),
    });
  }),
);

// GET /api/organizations/:organizationId
router.get(
  '/:organizationId',
  mongoIdParam('organizationId'),
  validateRequest,
  asyncHandler(async (req, res) => {
    if (String(req.params.organizationId) !== req.organizationIdStr) {
      throw new AppError('Not authorized to access this organization', 403, 'TENANT_FORBIDDEN');
    }
    res.json({
      success: true,
      data: serializeOrg(req.organization),
    });
  }),
);

// PUT /api/organizations/:organizationId
router.put(
  '/:organizationId',
  mongoIdParam('organizationId'),
  orgUpdateRules,
  requireOrgRole('admin'),
  asyncHandler(async (req, res) => {
    if (String(req.params.organizationId) !== req.organizationIdStr) {
      throw new AppError('Not authorized to update this organization', 403, 'TENANT_FORBIDDEN');
    }

    const update = buildOrgUpdatePayload(req.body);
    const updated = await Organization.findByIdAndUpdate(
      req.organizationId,
      { $set: update },
      { new: true, runValidators: true },
    );

    if (!updated) {
      throw new AppError('Organization not found', 404, 'NOT_FOUND');
    }

    res.json({
      success: true,
      data: serializeOrg(updated),
    });
  }),
);

// GET /api/organizations/:organizationId/users
router.get(
  '/:organizationId/users',
  mongoIdParam('organizationId'),
  validateRequest,
  asyncHandler(async (req, res) => {
    if (String(req.params.organizationId) !== req.organizationIdStr) {
      throw new AppError('Not authorized to access this organization', 403, 'TENANT_FORBIDDEN');
    }

    const users = await User.find(scopeQuery(req))
      .select('-password -mfaSecret -mfaBackupCodes -otpCode -resetPasswordToken')
      .sort({ firstName: 1, lastName: 1 })
      .lean();

    const taskCounts = await Task.aggregate([
      { $match: { organizationId: req.organizationId, assignee: { $ne: null } } },
      { $group: { _id: '$assignee', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(taskCounts.map((row) => [String(row._id), row.count]));

    const data = users.map((u) => ({
      ...serializeWorkspaceUser(u),
      tasksCount: countMap.get(String(u._id)) || 0,
    }));

    res.json({ success: true, data });
  }),
);

router.use(errorHandler);

module.exports = router;
