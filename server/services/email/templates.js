function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderLayout({ title, accentColor = '#4f46e5', bodyHtml, footerNote = '' }) {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr>
      <td style="background:${accentColor};padding:28px 24px;text-align:center;">
        <h1 style="margin:0;font-size:22px;font-weight:700;color:#ffffff;">${escapeHtml(title)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 24px;line-height:1.6;font-size:15px;color:#374151;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        ${footerNote ? `<p style="margin:0 0 6px;">${escapeHtml(footerNote)}</p>` : ''}
        <p style="margin:0;">&copy; ${year} Ping Tasks. Automated notification &mdash; please do not reply.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function welcomeEmail({ name, organizationName, appLink }) {
  const safeName = escapeHtml(name || 'there');
  const safeOrg = escapeHtml(organizationName);
  const safeLink = escapeHtml(appLink);

  const html = renderLayout({
    title: `Welcome to ${organizationName}`,
    accentColor: '#059669',
    bodyHtml: `
      <p style="margin-top:0;">Hi ${safeName},</p>
      <p>Your account in <strong>${safeOrg}</strong> is ready. You can now organize projects, track tasks on the Kanban board, collaborate in comments, and keep deadlines on track.</p>
      ${appLink ? `<p style="text-align:center;margin:28px 0;"><a href="${safeLink}" style="display:inline-block;padding:12px 28px;background:#059669;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Open Workspace</a></p>` : ''}
    `,
  });

  const text = `Hi ${name || 'there'},\n\nWelcome to ${organizationName} on Ping Tasks! Your account is ready.${appLink ? `\n\nOpen your workspace: ${appLink}` : ''}`;

  return {
    subject: `Welcome to ${organizationName} on Ping Tasks`,
    html,
    text,
  };
}

function passwordResetEmail({ name, resetLink }) {
  const safeName = escapeHtml(name || 'there');
  const safeLink = escapeHtml(resetLink);

  const html = renderLayout({
    title: 'Password Reset Request',
    accentColor: '#dc2626',
    bodyHtml: `
      <p style="margin-top:0;">Hi ${safeName},</p>
      <p>We received a request to reset the password for your account. Click the button below to choose a new password.</p>
      <p style="text-align:center;margin:28px 0;">
        <a href="${safeLink}" style="display:inline-block;padding:12px 28px;background:#dc2626;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Reset Password</a>
      </p>
      <div style="background:#fef2f2;border-left:4px solid #dc2626;padding:14px 16px;border-radius:6px;margin:20px 0;font-size:13px;color:#7f1d1d;">
        <ul style="margin:0;padding-left:18px;">
          <li>This link expires in 1 hour.</li>
          <li>It can only be used once.</li>
          <li>If you did not request this reset, no action is needed.</li>
        </ul>
      </div>
      <p style="font-size:13px;color:#6b7280;word-break:break-all;">Or copy this link into your browser:<br /><a href="${safeLink}" style="color:#dc2626;">${safeLink}</a></p>
    `,
  });

  const text = [
    `Hi ${name || 'there'},`,
    '',
    'We received a request to reset your password.',
    `Reset link (expires in 1 hour, single-use): ${resetLink}`,
    '',
    'If you did not request this reset, you can safely ignore this email.',
  ].join('\n');

  return {
    subject: 'Password Reset Request - Ping',
    html,
    text,
  };
}

function taskAssignedEmail({ recipientName, taskTitle, projectName, priority, dueDate, assignedBy, appLink }) {
  const safeName = escapeHtml(recipientName || 'there');
  const safeTitle = escapeHtml(taskTitle);
  const safeProject = escapeHtml(projectName || 'General');
  const safePriority = escapeHtml(priority || 'medium');
  const safeDue = dueDate ? escapeHtml(new Date(dueDate).toLocaleDateString()) : 'No due date';
  const safeBy = escapeHtml(assignedBy || 'A teammate');
  const safeLink = escapeHtml(appLink);

  const html = renderLayout({
    title: 'New Task Assigned',
    accentColor: '#2563eb',
    bodyHtml: `
      <p style="margin-top:0;">Hi ${safeName},</p>
      <p><strong>${safeBy}</strong> assigned a task to you:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#111827;">${safeTitle}</p>
        <p style="margin:4px 0;font-size:13px;"><strong>Project:</strong> ${safeProject}</p>
        <p style="margin:4px 0;font-size:13px;"><strong>Priority:</strong> ${safePriority}</p>
        <p style="margin:4px 0;font-size:13px;"><strong>Due:</strong> ${safeDue}</p>
      </div>
      ${appLink ? `<p style="text-align:center;margin:24px 0;"><a href="${safeLink}" style="display:inline-block;padding:11px 26px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">View Task</a></p>` : ''}
    `,
  });

  const text = `Hi ${recipientName || 'there'},\n\n${assignedBy || 'A teammate'} assigned you a task: ${taskTitle}\nProject: ${projectName || 'General'}\nPriority: ${priority || 'medium'}\nDue: ${dueDate ? new Date(dueDate).toLocaleDateString() : 'No due date'}${appLink ? `\n\nView task: ${appLink}` : ''}`;

  return {
    subject: `Task Assigned: ${taskTitle}`,
    html,
    text,
  };
}

function taskReminderEmail({ recipientName, taskTitle, status, priority, dueDate, isOverdue, appLink }) {
  const safeName = escapeHtml(recipientName || 'there');
  const safeTitle = escapeHtml(taskTitle);
  const safeStatus = escapeHtml(status || 'todo');
  const safePriority = escapeHtml(priority || 'medium');
  const safeDue = dueDate ? escapeHtml(new Date(dueDate).toLocaleDateString()) : 'N/A';
  const safeLink = escapeHtml(appLink);
  const headline = isOverdue ? 'Task Overdue Reminder' : 'Upcoming Deadline Reminder';
  const accent = isOverdue ? '#dc2626' : '#d97706';

  const html = renderLayout({
    title: headline,
    accentColor: accent,
    bodyHtml: `
      <p style="margin-top:0;">Hi ${safeName},</p>
      <p>${isOverdue ? 'This task is past its due date:' : 'This task is due soon:'}</p>
      <div style="background:#f8fafc;border-left:4px solid ${accent};border-radius:6px;padding:16px;margin:18px 0;">
        <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#111827;">${safeTitle}</p>
        <p style="margin:4px 0;font-size:13px;"><strong>Due Date:</strong> ${safeDue}</p>
        <p style="margin:4px 0;font-size:13px;"><strong>Status:</strong> ${safeStatus}</p>
        <p style="margin:4px 0;font-size:13px;"><strong>Priority:</strong> ${safePriority}</p>
      </div>
      ${appLink ? `<p style="text-align:center;margin:24px 0;"><a href="${safeLink}" style="display:inline-block;padding:11px 26px;background:${accent};color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Open Task Board</a></p>` : ''}
    `,
  });

  const text = `Hi ${recipientName || 'there'},\n\n${headline}: ${taskTitle}\nDue: ${dueDate ? new Date(dueDate).toLocaleDateString() : 'N/A'}\nStatus: ${status || 'todo'}\nPriority: ${priority || 'medium'}${appLink ? `\n\nOpen workspace: ${appLink}` : ''}`;

  return {
    subject: `${isOverdue ? 'Overdue' : 'Reminder'}: ${taskTitle}`,
    html,
    text,
  };
}

module.exports = {
  escapeHtml,
  renderLayout,
  welcomeEmail,
  passwordResetEmail,
  taskAssignedEmail,
  taskReminderEmail,
};
