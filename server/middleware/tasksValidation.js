const { body, param, query, validationResult } = require('express-validator');
const { AppError } = require('./errorHandler');

const validateRequest = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(
      new AppError(
        errors.array()[0]?.msg || 'Validation failed',
        400,
        'VALIDATION_ERROR',
        errors.array().map((err) => ({
          field: err.path || err.param,
          message: err.msg,
        })),
      ),
    );
  }
  next();
};

const mongoIdParam = (name = 'id') =>
  param(name).isMongoId().withMessage(`Invalid ${name} identifier`);

const orgRegisterRules = [
  body('organizationName').trim().isLength({ min: 2, max: 120 }).withMessage('Organization name must be between 2 and 120 characters'),
  body('domain')
    .trim()
    .toLowerCase()
    .matches(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/)
    .isLength({ min: 2, max: 120 })
    .withMessage('Domain may only contain lowercase letters, numbers, hyphens, and dots'),
  body('firstName').optional().trim().isLength({ min: 1, max: 80 }),
  body('lastName').optional().trim().isLength({ min: 1, max: 80 }),
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('email').trim().isEmail().normalizeEmail().withMessage('A valid email address is required'),
  body('password').isString().isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('plan').optional().isIn(['free', 'pro', 'enterprise']).withMessage('Invalid plan selection'),
  validateRequest,
];

const orgUpdateRules = [
  body('name').optional().trim().isLength({ min: 2, max: 120 }).withMessage('Organization name must be between 2 and 120 characters'),
  body('settings').optional().isObject().withMessage('Settings must be an object'),
  body('settings.defaultTaskStatus').optional().isIn(['todo', 'in-progress', 'review', 'done']).withMessage('Invalid default task status'),
  body('settings.reminderLeadHours').optional().isInt({ min: 1, max: 168 }).withMessage('reminderLeadHours must be between 1 and 168'),
  validateRequest,
];

const projectCreateRules = [
  body('name').trim().isLength({ min: 2, max: 140 }).withMessage('Project name must be between 2 and 140 characters'),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('color').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Color must be a 6-digit hex code'),
  body('status').optional().isIn(['planning', 'active', 'on-hold', 'completed', 'archived']).withMessage('Invalid project status'),
  body('startDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid start date'),
  body('endDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid end date'),
  validateRequest,
];

const projectUpdateRules = [
  mongoIdParam('id'),
  body('name').optional().trim().isLength({ min: 2, max: 140 }).withMessage('Project name must be between 2 and 140 characters'),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('color').optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage('Color must be a 6-digit hex code'),
  body('status').optional().isIn(['planning', 'active', 'on-hold', 'completed', 'archived']).withMessage('Invalid project status'),
  body('startDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid start date'),
  body('endDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid end date'),
  validateRequest,
];

const taskCreateRules = [
  body('title').trim().isLength({ min: 2, max: 200 }).withMessage('Task title must be between 2 and 200 characters'),
  body('description').optional().trim().isLength({ max: 4000 }),
  body('status').optional().isIn(['todo', 'in-progress', 'review', 'done']).withMessage('Invalid task status'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']).withMessage('Invalid task priority'),
  body('assignee').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid assignee'),
  body('projectId').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid projectId'),
  body('project').optional({ nullable: true }).trim().isLength({ max: 140 }),
  body('dueDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid due date'),
  body('tags').optional().isArray({ max: 20 }).withMessage('Tags must be an array'),
  body('tags.*').optional().trim().isLength({ min: 1, max: 40 }),
  body('position').optional().isNumeric(),
  validateRequest,
];

const taskUpdateRules = [
  mongoIdParam('id'),
  body('title').optional().trim().isLength({ min: 2, max: 200 }),
  body('description').optional().trim().isLength({ max: 4000 }),
  body('status').optional().isIn(['todo', 'in-progress', 'review', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  body('assignee').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid assignee'),
  body('projectId').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('Invalid projectId'),
  body('project').optional({ nullable: true }).trim().isLength({ max: 140 }),
  body('dueDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid due date'),
  body('tags').optional().isArray({ max: 20 }),
  body('tags.*').optional().trim().isLength({ min: 1, max: 40 }),
  body('position').optional().isNumeric(),
  validateRequest,
];

const taskMoveRules = [
  mongoIdParam('id'),
  body('status').isIn(['todo', 'in-progress', 'review', 'done']).withMessage('Invalid task status'),
  body('position').optional().isNumeric(),
  validateRequest,
];

const taskCommentRules = [
  mongoIdParam('id'),
  body('text').trim().isLength({ min: 1, max: 2000 }).withMessage('Comment text is required'),
  validateRequest,
];

const collaboratorRules = [
  mongoIdParam('id'),
  body('userId').isMongoId().withMessage('Valid userId is required'),
  validateRequest,
];

const taskAttachmentRules = [
  mongoIdParam('id'),
  body('fileId').isMongoId().withMessage('Valid fileId is required'),
  validateRequest,
];

const workspaceUserUpdateRules = [
  mongoIdParam('id'),
  body('role').optional().isIn(['admin', 'manager', 'member']).withMessage('Invalid workspace role'),
  body('status').optional().isIn(['Active', 'Inactive']).withMessage('Invalid status'),
  body('department').optional({ nullable: true }).trim().isLength({ max: 100 }),
  body('jobTitle').optional({ nullable: true }).trim().isLength({ max: 100 }),
  body('bio').optional({ nullable: true }).trim().isLength({ max: 500 }),
  body('phoneNumber').optional({ nullable: true }).trim().isLength({ max: 40 }),
  body('firstName').optional().trim().isLength({ min: 1, max: 80 }),
  body('lastName').optional().trim().isLength({ min: 1, max: 80 }),
  validateRequest,
];

const notificationListQueryRules = [
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('skip').optional().isInt({ min: 0 }),
  query('unreadOnly').optional().isIn(['true', 'false', true, false]),
  validateRequest,
];

const notificationActionRules = [
  mongoIdParam('id'),
  body('action').isIn(['complete', 'dismiss', 'read']).withMessage('Invalid notification action'),
  validateRequest,
];

module.exports = {
  validateRequest,
  mongoIdParam,
  orgRegisterRules,
  orgUpdateRules,
  projectCreateRules,
  projectUpdateRules,
  taskCreateRules,
  taskUpdateRules,
  taskMoveRules,
  taskCommentRules,
  collaboratorRules,
  taskAttachmentRules,
  workspaceUserUpdateRules,
  notificationListQueryRules,
  notificationActionRules,
};
