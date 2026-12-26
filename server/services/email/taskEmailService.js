const { emailNotificationsEnabled, skippedEmailResult } = require('../../utils/notificationPreferences');
const templates = require('./templates');

function getMailContext() {
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER || 'noreply@ping.local';
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  let transporter = null;
  try {
    const legacyEmailService = require('../../utils/emailService');
    transporter = legacyEmailService.transporter || null;
  } catch (_err) {
    // Email environment variables are optional during tests or local dev.
    transporter = null;
  }
  return { from, frontendUrl, transporter };
}

async function sendTransactionalEmail({ to, subject, html, text, checkPreferences = false }) {
  if (!to) return { sent: false, reason: 'Recipient email missing' };

  if (checkPreferences) {
    const allowed = await emailNotificationsEnabled(to);
    if (!allowed) {
      return { sent: false, skipped: true, ...skippedEmailResult() };
    }
  }

  const { from, transporter } = getMailContext();

  if (process.env.NODE_ENV !== 'production' || !transporter) {
    console.log(`[TaskEmail] (${process.env.NODE_ENV === 'production' ? 'no-smtp' : 'dev'}) to=${to} subject="${subject}"`);
    return { sent: true, mode: 'logged' };
  }

  try {
    await transporter.sendMail({ from, to, subject, html, text });
    return { sent: true, mode: 'smtp' };
  } catch (err) {
    console.error('[TaskEmail] Delivery failed:', err.message);
    return { sent: false, error: err.message };
  }
}

async function sendWelcomeEmail(options) {
  const { frontendUrl } = getMailContext();
  const { subject, html, text } = templates.welcomeEmail({
    ...options,
    appLink: options.appLink || `${frontendUrl}/home`,
  });
  return sendTransactionalEmail({
    to: options.email,
    subject,
    html,
    text,
    checkPreferences: false,
  });
}

async function sendPasswordResetLinkEmail(options) {
  const { subject, html, text } = templates.passwordResetEmail(options);
  return sendTransactionalEmail({
    to: options.email,
    subject,
    html,
    text,
    checkPreferences: false,
  });
}

async function sendTaskAssignedEmail(options) {
  const { frontendUrl } = getMailContext();
  const { subject, html, text } = templates.taskAssignedEmail({
    ...options,
    appLink: options.appLink || `${frontendUrl}/home`,
  });
  return sendTransactionalEmail({
    to: options.email,
    subject,
    html,
    text,
    checkPreferences: true,
  });
}

async function sendTaskReminderEmail(options) {
  const { frontendUrl } = getMailContext();
  const { subject, html, text } = templates.taskReminderEmail({
    ...options,
    appLink: options.appLink || `${frontendUrl}/home`,
  });
  return sendTransactionalEmail({
    to: options.email,
    subject,
    html,
    text,
    checkPreferences: true,
  });
}

module.exports = {
  getMailContext,
  sendTransactionalEmail,
  sendWelcomeEmail,
  sendPasswordResetLinkEmail,
  sendTaskAssignedEmail,
  sendTaskReminderEmail,
};
