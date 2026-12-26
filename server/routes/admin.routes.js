const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const Role = require('../models/Role');
const JobTitle = require('../models/JobTitle');
const Employee = require('../models/Employee');
const User = require('../models/User');
const JobRequisition = require('../models/JobRequisition');
const Notification = require('../models/Notification');
const { authMiddleware, requireRole } = require('../middleware/auth');

// All admin routes require authentication and Admin role
router.use(authMiddleware);
router.use(requireRole('Admin'));

// A dedicated capability: generic user and role updates must never grant it.
router.put('/users/:id/attendance-regularization-reviewer', async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id) || !req.body ||
        Object.keys(req.body).length !== 1 || typeof req.body.enabled !== 'boolean') {
        return res.status(400).json({ message: 'Provide a valid user ID and a boolean enabled value.' });
    }
    let session;
    try {
        session = await mongoose.startSession();
        let updated;
        await session.withTransaction(async () => {
            const previous = await User.findById(req.params.id).session(session).lean();
            if (!previous) {
                const error = new Error('User not found.');
                error.status = 404;
                throw error;
            }
            if ((previous.attendanceRegularizationReviewer === true) === req.body.enabled) {
                updated = previous;
                return;
            }
            updated = await User.findByIdAndUpdate(req.params.id,
                { $set: { attendanceRegularizationReviewer: req.body.enabled } },
                { new: true, session, runValidators: true }).lean();
            await AuditLog.create([{
                actor: { userId: String(req.user._id), userName: req.user.fullName || req.user.email, userEmail: req.user.email, role: req.user.role },
                action: 'User Updated', ipAddress: req.ip || 'Unknown', userAgent: req.get('user-agent'),
                description: `${req.body.enabled ? 'Granted' : 'Revoked'} attendance regularization reviewer access for ${previous.fullName || previous.email}`,
                metadata: { targetUserId: String(previous._id), capability: 'attendanceRegularizationReviewer', enabled: req.body.enabled },
            }], { session });
        });
        res.json({ userId: String(updated._id), enabled: updated.attendanceRegularizationReviewer === true });
    } catch (error) {
        if (error.status) return res.status(error.status).json({ message: error.message });
        console.error('Error updating attendance reviewer access:', error);
        res.status(500).json({ message: 'Failed to update attendance reviewer access.' });
    } finally {
        if (session) await session.endSession();
    }
});

const writeJobTitleAudit = (req, action, description, metadata = {}, session) => {
    const auditEntry = {
        actor: {
            userId: req.user._id.toString(),
            userName: req.user.fullName || req.user.email,
            userEmail: req.user.email,
            initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
            role: req.user.role,
        },
        action: 'Config Update',
        actionColor: 'purple',
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
        userAgent: req.headers['user-agent'],
        description,
        status: 'Success',
        metadata: { entity: 'JobTitle', operation: action, ...metadata },
    };
    return session ? AuditLog.create([auditEntry], { session }) : AuditLog.create(auditEntry);
};

router.get('/job-titles', async (req, res) => {
    try {
        const jobTitles = await JobTitle.find().populate('reportsTo', 'title').sort({ title: 1 }).lean();
        res.json({ jobTitles });
    } catch (error) {
        console.error('Error fetching admin job titles:', error);
        res.status(500).json({ message: 'Failed to load job titles.' });
    }
});

const validateReportsTo = async (reportsTo, currentId = null) => {
    if (!reportsTo) return null;
    if (!mongoose.isValidObjectId(reportsTo)) throw Object.assign(new Error('Select a valid reporting title.'), { status: 400 });
    if (currentId && String(reportsTo) === String(currentId)) throw Object.assign(new Error('A job title cannot report to itself.'), { status: 400 });
    const parent = await JobTitle.findById(reportsTo).select('_id').lean();
    if (!parent) throw Object.assign(new Error('The selected reporting title was not found.'), { status: 400 });

    const visited = new Set([String(currentId)]);
    let cursor = parent;
    while (cursor) {
        const cursorId = String(cursor._id);
        if (visited.has(cursorId)) throw Object.assign(new Error('This reporting line would create a circular hierarchy.'), { status: 400 });
        visited.add(cursorId);
        const nextId = (await JobTitle.findById(cursor._id).select('reportsTo').lean())?.reportsTo;
        cursor = nextId ? await JobTitle.findById(nextId).select('_id').lean() : null;
    }
    return parent._id;
};

router.post('/job-titles', async (req, res) => {
    try {
        const title = String(req.body?.title || '').trim();
        if (!title || title.length > 100) return res.status(400).json({ message: 'Enter a job title between 1 and 100 characters.' });
        const reportsTo = await validateReportsTo(req.body?.reportsTo);
        const jobTitle = await JobTitle.create({ title, reportsTo });
        await writeJobTitleAudit(req, 'created', `Job title added: ${title}`, { jobTitleId: String(jobTitle._id), title, reportsTo: reportsTo ? String(reportsTo) : null });
        res.status(201).json({ jobTitle });
    } catch (error) {
        if (error.status) return res.status(error.status).json({ message: error.message });
        if (error.code === 11000) return res.status(409).json({ message: 'That job title already exists.' });
        console.error('Error creating job title:', error);
        res.status(500).json({ message: 'Failed to add job title.' });
    }
});

router.put('/job-titles/:id', async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid job title.' });
        const title = String(req.body?.title || '').trim();
        if (!title || title.length > 100) return res.status(400).json({ message: 'Enter a job title between 1 and 100 characters.' });
        const previous = await JobTitle.findById(req.params.id).lean();
        if (!previous) return res.status(404).json({ message: 'Job title not found.' });
        const reportsTo = Object.prototype.hasOwnProperty.call(req.body || {}, 'reportsTo')
            ? await validateReportsTo(req.body.reportsTo, req.params.id)
            : previous.reportsTo || null;
        const reportsToChanged = String(previous.reportsTo || '') !== String(reportsTo || '');
        if (previous.title === title && !reportsToChanged) return res.json({ jobTitle: previous });
        const session = await mongoose.startSession();
        let jobTitle;
        let affectedEmployees = [];
        let affectedUsers = [];
        try {
            await session.withTransaction(async () => {
                affectedEmployees = previous.title === title ? [] : await Employee.find({ jobTitle: previous.title })
                    .select('_id firstName lastName email userRef')
                    .session(session)
                    .lean();
                affectedUsers = previous.title === title ? [] : await User.find({ jobTitle: previous.title })
                    .select('_id employeeRef email firstName fullName')
                    .session(session)
                    .lean();
                jobTitle = await JobTitle.findByIdAndUpdate(req.params.id, { $set: { title, reportsTo } }, { new: true, runValidators: true, session });
                if (previous.title !== title) {
                    await Promise.all([
                        Employee.updateMany({ jobTitle: previous.title }, { $set: { jobTitle: title } }, { session }),
                        User.updateMany({ jobTitle: previous.title }, { $set: { jobTitle: title } }, { session }),
                        JobRequisition.updateMany({ title: previous.title }, { $set: { title } }, { session }),
                    ]);
                }
                const employeeAuditEntries = affectedEmployees.map(employee => {
                    const employeeName = [employee.firstName, employee.lastName].filter(Boolean).join(' ') || employee.email;
                    return {
                        actor: {
                            userId: req.user._id.toString(),
                            userName: req.user.fullName || req.user.email,
                            userEmail: req.user.email,
                            initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
                            role: req.user.role,
                        },
                        action: 'User Updated',
                        actionColor: 'blue',
                        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
                        userAgent: req.headers['user-agent'],
                        description: `Employee ${employeeName} job title changed from ${previous.title} to ${title}`,
                        status: 'Success',
                        metadata: {
                            employeeId: String(employee._id),
                            employeeName,
                            changes: [{ field: 'jobTitle', oldValue: previous.title, newValue: title }],
                        },
                    };
                });
                const employeeIds = new Set(affectedEmployees.map(employee => String(employee._id)));
                const accountOnlyAuditEntries = affectedUsers
                    .filter(user => !user.employeeRef || !employeeIds.has(String(user.employeeRef)))
                    .map(user => ({
                        actor: {
                            userId: req.user._id.toString(),
                            userName: req.user.fullName || req.user.email,
                            userEmail: req.user.email,
                            initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
                            role: req.user.role,
                        },
                        action: 'User Updated',
                        actionColor: 'blue',
                        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
                        userAgent: req.headers['user-agent'],
                        description: `Employee ${user.fullName || user.email} job title changed from ${previous.title} to ${title}`,
                        status: 'Success',
                        metadata: {
                            employeeId: String(user.employeeRef || user._id),
                            employeeName: user.fullName || user.email,
                            changes: [{ field: 'jobTitle', oldValue: previous.title, newValue: title }],
                        },
                    }));
                if (employeeAuditEntries.length || accountOnlyAuditEntries.length) {
                    await AuditLog.insertMany([...employeeAuditEntries, ...accountOnlyAuditEntries], { session });
                }
                await writeJobTitleAudit(req, 'updated', `Job title updated: ${previous.title}${previous.title !== title ? ` → ${title}` : ''}${reportsToChanged ? ' (reporting line changed)' : ''}`, {
                    jobTitleId: String(jobTitle._id), oldTitle: previous.title, title,
                    oldReportsTo: previous.reportsTo ? String(previous.reportsTo) : null,
                    reportsTo: reportsTo ? String(reportsTo) : null,
                }, session);
            });
        } finally {
            await session.endSession();
        }

        const recipientsById = new Map();
        for (const employee of affectedEmployees) {
            const user = affectedUsers.find(account =>
                (employee.userRef && String(account._id) === String(employee.userRef)) ||
                (account.employeeRef && String(account.employeeRef) === String(employee._id)) ||
                (employee.email && account.email?.toLowerCase() === employee.email.toLowerCase()),
            );
            const key = user ? String(user._id) : `employee:${employee._id}`;
            recipientsById.set(key, {
                user,
                email: user?.email || employee.email,
                firstName: user?.firstName || employee.firstName,
                fullName: user?.fullName || [employee.firstName, employee.lastName].filter(Boolean).join(' '),
                employeeId: employee._id,
            });
        }
        for (const user of affectedUsers) {
            const linkedEmployee = affectedEmployees.find(employee =>
                (user.employeeRef && String(employee._id) === String(user.employeeRef)) ||
                (employee.userRef && String(employee.userRef) === String(user._id)) ||
                (employee.email && user.email?.toLowerCase() === employee.email.toLowerCase()),
            );
            recipientsById.set(String(user._id), {
                user,
                email: user.email,
                firstName: user.firstName,
                fullName: user.fullName,
                employeeId: linkedEmployee?._id || user.employeeRef || user._id,
            });
        }
        for (const recipient of recipientsById.values()) {
            try {
                if (recipient.user?._id) {
                    await Notification.create({
                        title: 'Congratulations on your new role!',
                        message: `Your job title has been updated to ${title}. Congratulations!`,
                        type: 'success',
                        category: 'hr',
                        source: 'employee-job-title-change',
                        sourceKey: `job-title-change:${recipient.employeeId}:${Date.now()}`,
                        targetUser: recipient.user._id,
                        metadata: { employeeId: String(recipient.employeeId), field: 'jobTitle', oldTitle: previous.title, newTitle: title },
                    });
                }
                if (recipient.email && process.env.NODE_ENV === 'production') {
                    const escapeHtml = value => String(value || '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
                    const { transporter } = require('../utils/emailService');
                    await transporter.sendMail({
                        from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
                        to: recipient.email,
                        subject: 'Congratulations on your new role!',
                        html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1f2937"><h2 style="color:#047857">Congratulations, ${escapeHtml(recipient.firstName || recipient.fullName || 'there')}!</h2><p>Your job title has been updated to <strong>${escapeHtml(title)}</strong>.</p><p>We appreciate your contribution and wish you continued success in your role.</p><p><a href="${escapeHtml(process.env.FRONTEND_URL || '')}/home">Open employee portal</a></p></div>`,
                    });
                } else if (recipient.email) {
                    console.log(`📧 Job-title congratulation email would be sent to ${recipient.email}`);
                }
            } catch (notificationError) {
                console.error(`Failed to notify employee about renamed job title (${recipient.employeeId}):`, notificationError);
            }
        }
        res.json({ jobTitle });
    } catch (error) {
        if (error.status) return res.status(error.status).json({ message: error.message });
        if (error.code === 11000) return res.status(409).json({ message: 'That job title already exists.' });
        console.error('Error updating job title:', error);
        res.status(500).json({ message: 'Failed to update job title.' });
    }
});

router.delete('/job-titles/:id', async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid job title.' });
        const jobTitle = await JobTitle.findById(req.params.id).lean();
        if (!jobTitle) return res.status(404).json({ message: 'Job title not found.' });
        const [employeeCount, userCount, requisitionCount] = await Promise.all([
            Employee.countDocuments({ jobTitle: jobTitle.title }),
            User.countDocuments({ jobTitle: jobTitle.title }),
            JobRequisition.countDocuments({ title: jobTitle.title }),
        ]);
        if (employeeCount || userCount || requisitionCount) {
            return res.status(409).json({ message: 'This title is assigned to an employee or job posting. Update those records before deleting it.' });
        }
        if (await JobTitle.exists({ reportsTo: jobTitle._id })) {
            return res.status(409).json({ message: 'Other job titles report to this title. Reassign them before deleting it.' });
        }
        await JobTitle.deleteOne({ _id: req.params.id });
        await writeJobTitleAudit(req, 'deleted', `Job title deleted: ${jobTitle.title}`, { jobTitleId: String(jobTitle._id), title: jobTitle.title });
        res.json({ success: true, message: 'Job title deleted.' });
    } catch (error) {
        console.error('Error deleting job title:', error);
        res.status(500).json({ message: 'Failed to delete job title.' });
    }
});

// ============================================================
// GET /api/admin/logs
// Fetch audit logs with optional filtering and pagination
// ============================================================
router.get('/logs', async (req, res) => {
    try {
        const {
            page = 1,
            limit = 50,
            action,
            status,
            userId,
            from,
            to,
        } = req.query;

        const filter = {};

        if (action) filter.action = action;
        if (status) filter.status = status;
        if (userId) filter['actor.userId'] = userId;

        if (from || to) {
            filter.timestamp = {};
            if (from) filter.timestamp.$gte = new Date(from);
            if (to) filter.timestamp.$lte = new Date(to);
        }

        const skip = (Number(page) - 1) * Number(limit);

        const [logs, total] = await Promise.all([
            AuditLog.find(filter)
                .select('+attendanceLocation +loginLocation')
                .sort({ timestamp: -1 })
                .skip(skip)
                .limit(Number(limit)),
            AuditLog.countDocuments(filter),
        ]);

        res.json({
            logs,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                pages: Math.ceil(total / Number(limit)),
            },
        });
    } catch (error) {
        console.error('Error fetching audit logs:', error);
        res.status(500).json({ message: 'Failed to fetch audit logs' });
    }
});

// ============================================================
// GET /api/admin/roles
// Fetch all system roles
// ============================================================
router.get('/roles', async (req, res) => {
    try {
        const roles = await Role.find().sort({ name: 1 });
        res.json(roles);
    } catch (error) {
        console.error('Error fetching roles:', error);
        res.status(500).json({ message: 'Failed to fetch roles' });
    }
});

// ============================================================
// PUT /api/admin/roles/:id
// Update a specific role's permissions
// ============================================================
router.put('/roles/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { permissions } = req.body;

        const role = await Role.findById(id);
        if (!role) {
            return res.status(404).json({ message: 'Role not found' });
        }

        // Only update permissions (name and isSystem are locked)
        role.permissions = permissions;
        await role.save();

        await AuditLog.create({
            actor: {
                userId: req.user._id.toString(),
                userName: req.user.fullName || req.user.email,
                userEmail: req.user.email,
                initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
            },
            action: 'Role Changed',
            actionColor: 'purple',
            ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
            userAgent: req.headers['user-agent'],
            description: `Permissions updated for role: ${role.name}`,
            status: 'Success',
        });

        res.json({ message: 'Role updated successfully', role });
    } catch (error) {
        console.error('Error updating role:', error);
        res.status(500).json({ message: 'Failed to update role' });
    }
});

// ============================================================
// POST /api/admin/backup
// Trigger a JSON export/backup of all core collections
// ============================================================
router.get('/backup', async (req, res) => {
    try {
        const mongoose = require('mongoose');
        const db = mongoose.connection.db;

        // Discover all collections in the current database
        const collections = await db.listCollections().toArray();

        const backup = {
            exportedAt: new Date().toISOString(),
            databaseName: db.databaseName,
            collections: {},
        };

        for (const col of collections) {
            const docs = await db.collection(col.name).find({}).toArray();
            backup.collections[col.name] = docs;
        }

        // Write a backup audit log entry
        await AuditLog.create({
            actor: {
                userId: req.user._id.toString(),
                userName: req.user.fullName || req.user.email,
                userEmail: req.user.email,
                initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
            },
            action: 'Backup',
            actionColor: 'blue',
            ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
            userAgent: req.headers['user-agent'],
            description: `Database backup initiated by ${req.user.email}`,
            status: 'Success',
        });

        const filename = `backup-${new Date().toISOString().slice(0, 10)}.json`;
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'application/json');
        res.send(JSON.stringify(backup, null, 2));
    } catch (error) {
        console.error('Backup error:', error);
        res.status(500).json({ message: 'Backup failed' });
    }
});

// ============================================================
// POST /api/admin/restore
// Restore database from a previously exported backup JSON
// ============================================================
router.post('/restore', express.json({ limit: '100mb' }), async (req, res) => {
    try {
        const mongoose = require('mongoose');
        const db = mongoose.connection.db;
        const { exportedAt, collections } = req.body;

        if (!collections || typeof collections !== 'object') {
            return res.status(400).json({ message: 'Invalid backup file format' });
        }

        const collectionNames = Object.keys(collections);
        if (collectionNames.length === 0) {
            return res.status(400).json({ message: 'Backup file contains no collections' });
        }

        // Skip audit logs so we don't lose the restore audit trail
        const skipCollections = ['auditlogs'];
        const restored = [];
        const skipped = [];

        for (const colName of collectionNames) {
            if (skipCollections.includes(colName.toLowerCase())) {
                skipped.push(colName);
                continue;
            }

            const docs = collections[colName];
            if (!Array.isArray(docs)) {
                skipped.push(colName);
                continue;
            }

            const col = db.collection(colName);
            // Clear existing data
            await col.deleteMany({});
            // Insert backup data
            if (docs.length > 0) {
                await col.insertMany(docs);
            }
            restored.push({ name: colName, count: docs.length });
        }

        // Write a restore audit log entry
        await AuditLog.create({
            actor: {
                userId: req.user._id.toString(),
                userName: req.user.fullName || req.user.email,
                userEmail: req.user.email,
                initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
            },
            action: 'Restore',
            actionColor: 'orange',
            ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
            userAgent: req.headers['user-agent'],
            description: `Database restore from backup (${exportedAt || 'unknown date'}) by ${req.user.email}. Restored ${restored.length} collections.`,
            status: 'Success',
        });

        res.json({
            message: 'Restore completed successfully',
            restored,
            skipped,
        });
    } catch (error) {
        console.error('Restore error:', error);
        res.status(500).json({ message: 'Restore failed: ' + error.message });
    }
});

// ============================================================
// GET /api/budget/categories
// Returns the list of budget category names for dropdowns
// This endpoint is accessible by all authenticated users
// ============================================================
router.get('/categories', async (req, res) => {
    try {
        // Default categories (static for now — extend to DB model later)
        const categories = [
            { id: 1, name: "Salaries & Benefits" },
            { id: 2, name: "Operations" },
            { id: 3, name: "Marketing" },
            { id: 4, name: "IT & Infrastructure" },
            { id: 5, name: "Travel & Events" },
            { id: 6, name: "Procurement" },
        ];
        res.json(categories);
    } catch (error) {
        console.error('Error fetching budget categories:', error);
        res.status(500).json({ message: 'Failed to fetch budget categories' });
    }
});

// ============================================================
// GET /api/admin/system-settings
// Fetch system settings
// ============================================================
const SystemSettings = require('../models/SystemSettings');
const { validateSchedule } = require('../utils/attendance');
const { getMaintenanceState } = require('../utils/maintenanceMode');

router.get('/system-settings', async (req, res) => {
    try {
        let settings = await SystemSettings.findOne();
        if (!settings) {
            settings = await SystemSettings.create({});
        }
        res.json(settings);
    } catch (error) {
        console.error('Error fetching system settings:', error);
        res.status(500).json({ message: 'Failed to fetch system settings' });
    }
});

// ============================================================
// PATCH /api/admin/system-settings
// Update system settings
// ============================================================
const SUPPORTED_CURRENCIES = ['NGN', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'ZAR', 'GHS', 'KES', 'INR', 'CNY'];
const SUPPORTED_DATE_FORMATS = ['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'];

const isValidTimezone = (value) => {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return true;
    } catch {
        return false;
    }
};

const isHttpUrl = (value) => {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
        return false;
    }
};

// Validates and normalises the organisation-wide settings an admin may change.
// Anything not listed here (API keys, usage timestamps, legacy fields) is ignored.
const buildSystemSettingsUpdate = (body = {}) => {
    const update = {};
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

    if (has('companyName')) {
        const value = String(body.companyName ?? '').trim();
        if (value.length > 120) return { error: 'Company name must be 120 characters or fewer.' };
        update.companyName = value;
    }
    if (has('contactEmail')) {
        const value = String(body.contactEmail ?? '').trim().toLowerCase();
        if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { error: 'Enter a valid contact email address.' };
        update.contactEmail = value;
    }
    if (has('timezone')) {
        const value = String(body.timezone ?? '').trim();
        if (!value || !isValidTimezone(value)) return { error: 'Select a valid default timezone.' };
        update.timezone = value;
    }
    if (has('dateFormat')) {
        if (!SUPPORTED_DATE_FORMATS.includes(body.dateFormat)) return { error: 'Select a supported date format.' };
        update.dateFormat = body.dateFormat;
    }
    if (has('currency')) {
        if (!SUPPORTED_CURRENCIES.includes(body.currency)) return { error: 'Select a supported currency.' };
        update.currency = body.currency;
    }
    if (has('primaryColor')) {
        const value = String(body.primaryColor ?? '').trim();
        if (!/^#[0-9a-fA-F]{6}$/.test(value)) return { error: 'Enter the brand color as a 6-digit hex value, for example #137FEC.' };
        update.primaryColor = value;
    }
    if (has('logoUrl')) {
        const value = String(body.logoUrl ?? '').trim();
        if (value && (value.length > 2048 || !isHttpUrl(value))) return { error: 'Enter a valid http(s) logo URL.' };
        update.logoUrl = value;
    }
    if (has('reverseGeocoderPath')) {
        const value = body.reverseGeocoderPath;
        if (typeof value !== 'string' || (value &&
            (!/^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]+\/?$/.test(value) ||
             value.split('/').some(part => part === '.' || part === '..')))) {
            return { error: 'Enter a valid same-origin reverse-geocoder path.' };
        }
        update.reverseGeocoderPath = value;
    }
    if (has('maintenanceMode')) {
        if (typeof body.maintenanceMode !== 'boolean') return { error: 'Maintenance mode must be on or off.' };
        update.maintenanceMode = body.maintenanceMode;
    }
    if (has('attendanceSchedule')) {
        const error = validateSchedule(body.attendanceSchedule);
        if (error) return { error };
        update.attendanceSchedule = body.attendanceSchedule;
    }
    return { update };
};

router.patch('/system-settings', async (req, res) => {
    try {
        const { update, error } = buildSystemSettingsUpdate(req.body);
        if (error) return res.status(400).json({ message: error });
        let settings = await SystemSettings.findOne();
        if (!settings) {
            settings = new SystemSettings(update);
        } else {
            settings.set(update);
        }
        await settings.save();

        // Apply a maintenance-mode change immediately instead of waiting for the cache to expire
        if (Object.prototype.hasOwnProperty.call(update, 'maintenanceMode')) {
            getMaintenanceState().invalidate(settings.maintenanceMode === true);
        }
        // Audit log for setting update (field names only; values may be sensitive)
        await AuditLog.create({
            actor: {
                userId: req.user._id.toString(),
                userName: req.user.fullName || req.user.email,
                userEmail: req.user.email,
                initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
            },
            action: 'Config Update',
            actionColor: 'orange',
            ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
            userAgent: req.headers['user-agent'],
            description: `System settings updated by ${req.user.email}: ${Object.keys(update).join(', ') || 'no changes'}`,
            status: 'Success',
        });

        res.json({ message: 'Settings updated successfully', settings });
    } catch (error) {
        console.error('Error updating system settings:', error);
        res.status(500).json({ message: 'Failed to update system settings' });
    }
});

module.exports = router;
