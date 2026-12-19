// Personal notification preferences (User.preferences.emailNotifications / inAppNotifications).
// Security and account emails (password reset, verification, OTP, security alerts) never
// consult these; only informational/workflow notifications do.

const loadUserModel = () => require('../models/User');

const emailNotificationsEnabled = async (email, { UserModel } = {}) => {
  const address = String(email || '').trim().toLowerCase();
  if (!address) return true;
  try {
    const user = await (UserModel || loadUserModel())
      .findOne({ email: address })
      .select('preferences.emailNotifications')
      .lean();
    return user?.preferences?.emailNotifications !== false;
  } catch (error) {
    // Preference lookup problems must not block delivery.
    console.error('Email preference lookup failed:', error.message);
    return true;
  }
};

const inAppNotificationsEnabled = async (userId, { UserModel } = {}) => {
  if (!userId) return true;
  try {
    const user = await (UserModel || loadUserModel())
      .findById(userId)
      .select('preferences.inAppNotifications')
      .lean();
    return user?.preferences?.inAppNotifications !== false;
  } catch (error) {
    console.error('In-app preference lookup failed:', error.message);
    return true;
  }
};

const skippedEmailResult = () => ({
  success: true,
  skipped: true,
  message: 'Recipient has turned off email notifications',
});

module.exports = { emailNotificationsEnabled, inAppNotificationsEnabled, skippedEmailResult };
