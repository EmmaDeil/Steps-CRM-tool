const Organization = require('../models/Organization');
const Task = require('../models/Task');
const { createTaskNotification } = require('../utils/taskNotifications');
const { sendTaskReminderEmail } = require('../services/email/taskEmailService');

const DEFAULT_INTERVAL_MS = 60 * 60 * 1000; // Hourly

const workerState = {
  isRunning: false,
  lastRunAt: null,
  lastSuccessAt: null,
  lastError: null,
  runsCompleted: 0,
  lastSummary: null,
  intervalId: null,
};

function utcDayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

async function runTaskReminderJob({ now = new Date(), logger = console } = {}) {
  if (workerState.isRunning) {
    return { skipped: true, reason: 'already-running' };
  }

  workerState.isRunning = true;
  workerState.lastRunAt = now.toISOString();

  const summary = {
    organizationsChecked: 0,
    tasksInspected: 0,
    overdueCreated: 0,
    dueSoonCreated: 0,
    duplicatesSkipped: 0,
    emailsSent: 0,
  };

  try {
    const organizations = await Organization.find({ isActive: { $ne: false } })
      .select('_id name settings')
      .lean();

    const todayKey = utcDayKey(now);

    for (const org of organizations) {
      summary.organizationsChecked += 1;
      const leadHours = Math.max(1, Math.min(168, Number(org.settings?.reminderLeadHours) || 24));
      const windowEnd = new Date(now.getTime() + leadHours * 60 * 60 * 1000);

      const tasks = await Task.find({
        organizationId: org._id,
        status: { $ne: 'done' },
        dueDate: { $ne: null, $lte: windowEnd },
        assignee: { $ne: null },
      })
        .populate('assignee', 'firstName lastName fullName email preferences')
        .lean();

      for (const task of tasks) {
        summary.tasksInspected += 1;
        const assignee = task.assignee;
        if (!assignee || !assignee._id) continue;

        const dueDate = new Date(task.dueDate);
        const isOverdue = dueDate.getTime() < now.getTime();
        const dueDayKey = utcDayKey(dueDate);
        const sourceKey = isOverdue
          ? `task-overdue:${task._id}:${todayKey}`
          : `task-due-soon:${task._id}:${dueDayKey}`;

        if (Array.isArray(task.reminderSentKeys) && task.reminderSentKeys.includes(sourceKey)) {
          summary.duplicatesSkipped += 1;
          continue;
        }

        const eventType = isOverdue ? 'task_overdue' : 'deadline_approaching';
        const title = isOverdue
          ? `Overdue task: ${task.title}`
          : `Deadline approaching: ${task.title}`;
        const message = isOverdue
          ? `"${task.title}" was due on ${dueDate.toLocaleDateString()}.`
          : `"${task.title}" is due on ${dueDate.toLocaleDateString()}.`;

        const result = await createTaskNotification({
          organizationId: org._id,
          targetUser: assignee._id,
          eventType,
          type: isOverdue ? 'warning' : 'info',
          title,
          message,
          link: `/home?taskId=${task._id}`,
          relatedTask: task._id,
          relatedProject: task.projectId || null,
          priority: isOverdue ? 'high' : 'normal',
          sourceKey,
          source: 'task-reminder-worker',
          metadata: { dueDate: dueDate.toISOString(), isOverdue },
        });

        await Task.updateOne(
          { _id: task._id, organizationId: org._id },
          { $addToSet: { reminderSentKeys: sourceKey } },
        );

        if (result.duplicate) {
          summary.duplicatesSkipped += 1;
          continue;
        }

        if (result.created) {
          if (isOverdue) summary.overdueCreated += 1;
          else summary.dueSoonCreated += 1;
        }

        if (assignee.email) {
          const recipientName =
            assignee.fullName ||
            [assignee.firstName, assignee.lastName].filter(Boolean).join(' ').trim() ||
            assignee.email;
          const mailResult = await sendTaskReminderEmail({
            email: assignee.email,
            recipientName,
            taskTitle: task.title,
            status: task.status,
            priority: task.priority,
            dueDate,
            isOverdue,
          });
          if (mailResult?.sent) summary.emailsSent += 1;
        }
      }
    }

    workerState.lastSuccessAt = new Date().toISOString();
    workerState.lastError = null;
    workerState.runsCompleted += 1;
    workerState.lastSummary = summary;
    return summary;
  } catch (err) {
    workerState.lastError = err.message;
    logger.error?.('[TaskReminderWorker] Run failed:', err.message);
    throw err;
  } finally {
    workerState.isRunning = false;
  }
}

function startTaskReminderWorker({ intervalMs } = {}) {
  if (workerState.intervalId) return workerState.intervalId;
  const resolvedInterval =
    Number(intervalMs) ||
    Number(process.env.TASK_REMINDER_INTERVAL_MS) ||
    DEFAULT_INTERVAL_MS;

  runTaskReminderJob().catch((err) => {
    console.error('[TaskReminderWorker] Initial run error:', err.message);
  });

  workerState.intervalId = setInterval(() => {
    runTaskReminderJob().catch((err) => {
      console.error('[TaskReminderWorker] Scheduled run error:', err.message);
    });
  }, resolvedInterval);

  if (typeof workerState.intervalId.unref === 'function') {
    workerState.intervalId.unref();
  }

  console.log(`[TaskReminderWorker] Started (interval: ${Math.round(resolvedInterval / 60000)}m)`);
  return workerState.intervalId;
}

function stopTaskReminderWorker() {
  if (workerState.intervalId) {
    clearInterval(workerState.intervalId);
    workerState.intervalId = null;
  }
}

function getTaskReminderWorkerStatus() {
  return {
    running: workerState.isRunning,
    scheduled: Boolean(workerState.intervalId),
    lastRunAt: workerState.lastRunAt,
    lastSuccessAt: workerState.lastSuccessAt,
    lastError: workerState.lastError,
    runsCompleted: workerState.runsCompleted,
    lastSummary: workerState.lastSummary,
  };
}

module.exports = {
  utcDayKey,
  runTaskReminderJob,
  startTaskReminderWorker,
  stopTaskReminderWorker,
  getTaskReminderWorkerStatus,
};
