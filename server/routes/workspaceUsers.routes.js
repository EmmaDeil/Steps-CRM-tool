const express = require('express');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Task = require('../models/Task');
const FileModel = require('../models/File');
const { authMiddleware } = require('../middleware/auth');
const {
  requireOrganization,
  requireOrgRole,
  scopeWorkspaceUsers,
  assertSameOrganization,
  toIdString,
  serializeWorkspaceUser,
} = require('../middleware/tenantScope');
const { workspaceUserUpdateRules, mongoIdParam, validateRequest } = require('../middleware/tasksValidation');
const { AppError, asyncHandler, errorHandler } = require('../middleware/errorHandler');

const router = express.Router();

router.use(authMiddleware, requireOrganization);

// GET /api/workspace-users
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const users = await User.find(scopeWorkspaceUsers(req))
      .select('-password -mfaSecret -mfaBackupCodes -otpCode -resetPasswordToken')
      .sort({ firstName: 1, lastName: 1 })
      .lean();

    const userMap = new Map(users.map((user) => [toIdString(user._id), user]));
    const employees = await Employee.find({
      $or: [
        { userRef: { $in: users.map((user) => user._id) } },
        { _id: { $in: users.map((user) => user.employeeRef).filter(Boolean) } },
      ],
    }).select('firstName lastName email status userRef').lean();
    const employeesByUser = new Map();
    for (const employee of employees) {
      const employeeId = toIdString(employee._id);
      const linkedUserId = toIdString(employee.userRef);
      const candidates = linkedUserId
        ? [userMap.get(linkedUserId)].filter(Boolean)
        : users.filter((user) => toIdString(user.employeeRef) === employeeId);
      for (const user of candidates) {
        if (user.employeeRef && toIdString(user.employeeRef) !== employeeId) continue;
        const userId = toIdString(user._id);
        if (!employeesByUser.has(userId)) employeesByUser.set(userId, employee);
      }
    }

    const taskCounts = await Task.aggregate([
      { $match: { organizationId: req.organizationId, assignee: { $ne: null } } },
      { $group: { _id: '$assignee', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(taskCounts.map((row) => [String(row._id), row.count]));

    res.json({
      success: true,
      data: users.map((u) => {
        const employee = employeesByUser.get(toIdString(u._id));
        return {
          ...serializeWorkspaceUser(u),
          employee: employee ? {
            firstName: employee.firstName,
            lastName: employee.lastName,
            email: employee.email,
            status: employee.status,
          } : null,
          tasksCount: countMap.get(String(u._id)) || 0,
        };
      }),
    });
  }),
);

// GET /api/workspace-users/:id
router.get(
  '/:id',
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id)
      .select('-password -mfaSecret -mfaBackupCodes -otpCode -resetPasswordToken')
      .lean();
    assertSameOrganization(req, user, 'User');
    res.json({ success: true, data: serializeWorkspaceUser(user) });
  }),
);

// PUT /api/workspace-users/:id
router.put(
  '/:id',
  workspaceUserUpdateRules,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    assertSameOrganization(req, user, 'User');

    const isSelf = toIdString(user._id) === toIdString(req.user._id);
    const isAdmin = req.organizationRole === 'admin';
    if (!isSelf && !isAdmin) {
      throw new AppError('Not authorized to update this user', 403, 'FORBIDDEN');
    }

    const profileFields = ['firstName', 'lastName', 'department', 'jobTitle', 'bio', 'phoneNumber'];
    for (const field of profileFields) {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    }

    if (req.body.role !== undefined) {
      if (!isAdmin) {
        throw new AppError('Only organization admins can change roles', 403, 'FORBIDDEN');
      }
      user.organizationRole = req.body.role;
    }

    if (req.body.status !== undefined) {
      if (!isAdmin) {
        throw new AppError('Only organization admins can change user status', 403, 'FORBIDDEN');
      }
      if (isSelf && req.body.status !== 'Active') {
        throw new AppError('You cannot deactivate your own account', 400, 'CANNOT_DEACTIVATE_SELF');
      }
      user.status = req.body.status;
    }

    await user.save();
    res.json({ success: true, data: serializeWorkspaceUser(user) });
  }),
);

// POST /api/workspace-users/avatar
router.post(
  '/avatar',
  asyncHandler(async (req, res) => {
    const { fileId } = req.body || {};
    if (!fileId || !/^[0-9a-fA-F]{24}$/.test(String(fileId))) {
      throw new AppError('Valid fileId is required', 400, 'VALIDATION_ERROR');
    }

    const file = await FileModel.findById(fileId).lean();
    assertSameOrganization(req, file, 'File');
    if (file.fileType !== 'avatar') {
      throw new AppError('File must be uploaded with fileType "avatar"', 400, 'INVALID_FILE_TYPE');
    }

    const avatarUrl = `/api/files/${file._id}`;
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { profilePicture: avatarUrl } },
      { new: true },
    ).select('-password');

    res.json({
      success: true,
      data: {
        avatar: avatarUrl,
        user: serializeWorkspaceUser(updated),
      },
    });
  }),
);

// DELETE /api/workspace-users/:id (deactivates user inside org)
router.delete(
  '/:id',
  requireOrgRole('admin'),
  mongoIdParam('id'),
  validateRequest,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    assertSameOrganization(req, user, 'User');

    if (toIdString(user._id) === toIdString(req.user._id)) {
      throw new AppError('You cannot deactivate your own account', 400, 'CANNOT_DEACTIVATE_SELF');
    }

    user.status = 'Inactive';
    await user.save();

    res.json({ success: true, message: 'User deactivated' });
  }),
);

router.use(errorHandler);

module.exports = router;
