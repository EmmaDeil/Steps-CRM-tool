const Task = require('../models/Task');
const Project = require('../models/Project');

async function recomputeProjectCounters(organizationId, projectId) {
  if (!organizationId || !projectId) return null;

  const [tasksCount, completedTasks] = await Promise.all([
    Task.countDocuments({ organizationId, projectId }),
    Task.countDocuments({ organizationId, projectId, status: 'done' }),
  ]);

  return Project.findOneAndUpdate(
    { _id: projectId, organizationId },
    { $set: { tasksCount, completedTasks } },
    { new: true },
  );
}

module.exports = { recomputeProjectCounters };
