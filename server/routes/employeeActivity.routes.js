const express = require('express');
const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const { authMiddleware } = require('../middleware/auth');
const { resolveEmployeeForUser } = require('../utils/employeeAccount');

const router = express.Router();

router.get('/:id/activity', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid employee ID' });
    const isHR = ['Admin', 'HR'].includes(req.user.role);
    if (!isHR) {
      const employee = await resolveEmployeeForUser(req.user);
      if (!employee || String(employee._id) !== id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
    }
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = { $or: [{ 'metadata.employeeId': id }, { 'metadata.employeeIds': id }, { 'metadata.employeeObjectIds': id }] };
    if (!isHR) filter.action = { $in: ['User Updated', 'Attendance Regularization', 'Attendance Work Request'] };
    const activities = await AuditLog.find(filter).sort({ timestamp: -1 }).limit(limit).lean();
    res.json({
      success: true,
      data: activities.map(activity => ({
        id: String(activity._id),
        action: activity.action,
        timestamp: activity.timestamp,
        description: isHR ? activity.description : activity.action === 'User Updated'
          ? activity.metadata?.changes?.find(change => change.field === 'jobTitle')
            ? `Your job title was updated to ${activity.metadata.changes.find(change => change.field === 'jobTitle').newValue || 'a new title'}. Congratulations!`
            : 'Your employee profile was updated.'
          : activity.action === 'Attendance Regularization'
            ? 'An attendance correction was reviewed.'
            : 'A work request was reviewed.',
        ...(isHR && { actorName: activity.actor?.userName }),
      })),
    });
  } catch (err) {
    console.error('Error fetching employee activity:', err);
    res.status(err.status || 500).json({ success: false, message: err.status ? err.message : 'Failed to fetch activity log' });
  }
});

module.exports = router;
