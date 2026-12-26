const express = require('express');
const crypto = require('crypto');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { authMiddleware } = require('../middleware/auth');
const { getClientIP } = require('../utils/auditContext');

const router = express.Router();

router.post('/mfa-setup', authMiddleware, async (req, res) => {
  try {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(req.user.email, 'Ping', secret);
    const qrCode = await QRCode.toDataURL(otpauthUrl);
    const user = await User.findOneAndUpdate(
      { _id: req.user._id, mfaEnabled: { $ne: true } },
      { $set: { mfaSecret: secret } },
      { new: true },
    );
    if (!user) {
      return res.status(409).json({ success: false, error: 'Two-factor authentication is already enabled. Manage it in your profile security settings.' });
    }
    return res.json({ success: true, data: { secret, qrCode, otpauthUrl } });
  } catch (error) {
    console.error('MFA setup error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate MFA setup' });
  }
});

router.post('/mfa-confirm', authMiddleware, async (req, res) => {
  try {
    const { code } = req.body;
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, error: 'Enter the 6-digit code from your authenticator app.' });
    }

    const user = await User.findById(req.user._id).select('+mfaSecret');
    if (!user) return res.status(401).json({ success: false, error: 'User not found.' });
    if (user.mfaEnabled) {
      return res.status(409).json({ success: false, error: 'Two-factor authentication is already enabled.' });
    }
    if (!user.mfaSecret) {
      return res.status(400).json({ success: false, error: 'MFA setup was not started. Start setup again.' });
    }
    if (!authenticator.check(code, user.mfaSecret)) {
      return res.status(400).json({ success: false, error: 'Invalid verification code. Please try again.' });
    }

    const backupCodes = Array.from({ length: 8 }, () => crypto.randomBytes(4).toString('hex'));
    const updated = await User.findOneAndUpdate(
      { _id: user._id, mfaEnabled: { $ne: true }, mfaSecret: user.mfaSecret },
      { $set: { mfaEnabled: true, mfaBackupCodes: backupCodes, mfaVerifiedAt: new Date() } },
      { new: true },
    );
    if (!updated) {
      return res.status(409).json({ success: false, error: 'MFA setup changed or was already completed. Check your 2FA status and start again if needed.' });
    }

    let auditWarning;
    try {
      await AuditLog.create({
        actor: {
          userId: req.user._id.toString(),
          userName: req.user.fullName || req.user.email,
          userEmail: req.user.email,
          initials: (req.user.fullName || req.user.email).substring(0, 2).toUpperCase(),
        },
        action: 'MFA Enabled',
        actionColor: 'green',
        ipAddress: getClientIP(req),
        userAgent: req.headers['user-agent'],
        description: `MFA enabled by ${req.user.email}`,
        status: 'Success',
      });
    } catch (error) {
      console.error('MFA enabled but audit logging failed:', error);
      auditWarning = '2FA was enabled, but the audit event could not be recorded. Contact your administrator.';
    }
    return res.json({ success: true, message: 'MFA enabled successfully', data: { backupCodes }, ...(auditWarning && { auditWarning }) });
  } catch (error) {
    console.error('MFA confirm error:', error);
    return res.status(500).json({ success: false, error: 'Failed to confirm MFA setup' });
  }
});

module.exports = router;
