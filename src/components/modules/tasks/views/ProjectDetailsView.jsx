import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowLeft, Plus, Edit3, Trash2, UserPlus, X } from 'lucide-react';
import { projectsAPI } from '../../../../services/tasksApi';
import { useTasksStore } from '../store/tasksStoreContext';
import { useTasksToast } from '../hooks/useTasksToast';
import { handleError } from '../utils/errorHandler';
import {
  PRIORITY_META,
  PROJECT_STATUS_META,
  formatShortDate,
  getEntityId,
  getUserDisplayName,
  getUserInitials,
} from '../utils/taskHelpers';

export default function ProjectDetailsView({ projectId, onEditProject, onCreateTaskForProject }) {
  const {
    projects,
    tasks,
    users,
    isOrgManager,
    user,
    navigateView,
    deleteProject,
    upsertProjectLocal,
    setSelectedTaskId,
  } = useTasksStore();
  const toast = useTasksToast();
  const [showCollabMenu, setShowCollabMenu] = useState(false);

  const project = useMemo(
    () => projects.find((p) => getEntityId(p) === projectId) || null,
    [projects, projectId],
  );

  const projectTasks = useMemo(
    () => tasks.filter((t) => getEntityId(t.projectId) === projectId),
    [tasks, projectId],
  );

  if (!project) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm text-slate-600 mb-4">Project not found or was removed.</p>
        <button
          type="button"
          onClick={() => navigateView('dashboard')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tasks
        </button>
      </div>
    );
  }

  const collaborators = Array.isArray(project.collaborators) ? project.collaborators : [];
  const canManageCollabs =
    isOrgManager || getEntityId(project.createdBy) === getEntityId(user);
  const availableUsers = users.filter(
    (u) =>
      u.status !== 'Inactive' &&
      getEntityId(u) !== getEntityId(project.createdBy) &&
      !collaborators.some((c) => getEntityId(c) === getEntityId(u)),
  );

  const doneCount = projectTasks.filter((t) => t.status === 'done').length;
  const totalCount = projectTasks.length;
  const progress = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const meta = PROJECT_STATUS_META[project.status] || PROJECT_STATUS_META.active;

  const handleAddCollaborator = async (userId) => {
    try {
      const updated = await projectsAPI.addCollaborator(projectId, userId);
      upsertProjectLocal(updated);
      setShowCollabMenu(false);
      toast.showSuccess('Collaborator added');
    } catch (err) {
      toast.showError(handleError(err, 'Add Collaborator'));
    }
  };

  const handleRemoveCollaborator = async (userId) => {
    try {
      const updated = await projectsAPI.removeCollaborator(projectId, userId);
      upsertProjectLocal(updated);
      toast.showSuccess('Collaborator removed');
    } catch (err) {
      toast.showError(handleError(err, 'Remove Collaborator'));
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete project "${project.name}"?`)) return;
    await deleteProject(projectId);
    navigateView('dashboard');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateView('dashboard')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tasks
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateTaskForProject(projectId)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Add Task
          </button>
          {isOrgManager && (
            <>
              <button
                type="button"
                onClick={() => onEditProject(project)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="w-4 h-4" />
                Edit
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      {/* Overview Header */}
      <div
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        style={{ borderLeft: `6px solid ${project.color || '#3b82f6'}` }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-900">{project.name}</h1>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.className}`}>
                {meta.label}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-2 max-w-2xl">
              {project.description || 'No description provided yet.'}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500 space-y-1">
            <p>Start: <span className="font-semibold text-slate-700">{project.startDate ? formatShortDate(project.startDate) : 'Not set'}</span></p>
            <p>End: <span className="font-semibold text-slate-700">{project.endDate ? formatShortDate(project.endDate) : 'Not set'}</span></p>
            <p>Owner: <span className="font-semibold text-slate-700">{getUserDisplayName(project.createdBy)}</span></p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-slate-600">Completion Progress</span>
            <span className="font-bold text-slate-900">{doneCount} / {totalCount} ({progress}%)</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${progress}%`, backgroundColor: project.color || '#3b82f6' }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Tasks linked to this project */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            Linked Tasks ({projectTasks.length})
          </h2>
          {projectTasks.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              No tasks linked to this project yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {projectTasks.map((task) => {
                const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
                return (
                  <button
                    key={getEntityId(task)}
                    type="button"
                    onClick={() => setSelectedTaskId(getEntityId(task))}
                    className="w-full py-3 px-2 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{task.title}</p>
                      <p className="text-xs text-slate-500 capitalize">
                        {task.status.replace('-', ' ')} &middot; {getUserDisplayName(task.assignee)}
                        {task.dueDate ? ` · Due ${formatShortDate(task.dueDate)}` : ''}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${priority.className}`}>
                      {priority.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Collaborators */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Collaborators</h2>
            {canManageCollabs && (
              <button
                type="button"
                onClick={() => setShowCollabMenu((prev) => !prev)}
                className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                title="Add collaborator"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            )}
          </div>

          {showCollabMenu && (
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {availableUsers.length === 0 ? (
                <p className="p-3 text-xs text-slate-400">Everyone is already on this project.</p>
              ) : (
                availableUsers.map((u) => (
                  <button
                    key={getEntityId(u)}
                    type="button"
                    onClick={() => handleAddCollaborator(getEntityId(u))}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-indigo-50 flex items-center gap-2"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">
                      {getUserInitials(u)}
                    </span>
                    <span className="truncate">{getUserDisplayName(u)}</span>
                  </button>
                ))
              )}
            </div>
          )}

          {collaborators.length === 0 ? (
            <p className="text-xs text-slate-400">No collaborators assigned yet.</p>
          ) : (
            <div className="space-y-2">
              {collaborators.map((collab) => (
                <div key={getEntityId(collab)} className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                      {getUserInitials(collab)}
                    </span>
                    <span className="truncate text-slate-800">{getUserDisplayName(collab)}</span>
                  </div>
                  {canManageCollabs && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCollaborator(getEntityId(collab))}
                      className="text-slate-400 hover:text-rose-600"
                      title="Remove collaborator"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

ProjectDetailsView.propTypes = {
  projectId: PropTypes.string.isRequired,
  onEditProject: PropTypes.func.isRequired,
  onCreateTaskForProject: PropTypes.func.isRequired,
};
