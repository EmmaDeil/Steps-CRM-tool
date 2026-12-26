import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import { RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { TasksStoreProvider } from './tasks/store/tasksStore';
import { useTasksStore } from './tasks/store/tasksStoreContext';
import TasksDashboard from './tasks/views/TasksDashboard';
import ProjectsView from './tasks/views/ProjectsView';
import ProjectDetailsView from './tasks/views/ProjectDetailsView';
import TaskFormModal from './tasks/components/TaskFormModal';
import TaskDetailsModal from './tasks/components/TaskDetailsModal';
import ProjectFormModal from './tasks/components/ProjectFormModal';
import { getEntityId } from './tasks/utils/taskHelpers';

function TasksWorkspaceShell({ moduleName }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    activeView,
    selectedProjectId,
    selectedTaskId,
    tasks,
    projects,
    users,
    loading,
    error,
    isOrgManager,
    user,
    loadAll,
    refreshError,
    navigateView,
    setSelectedTaskId,
    createTask,
    updateTask,
    deleteTask,
    addTaskComment,
    upsertTaskLocal,
    createProject,
    updateProject,
  } = useTasksStore();

  const [taskModalState, setTaskModalState] = useState(null);
  const [projectModalState, setProjectModalState] = useState(null);

  useEffect(() => {
    if (refreshError) {
      toast.error('Could not refresh tasks. Retrying automatically.', {
        id: 'tasks-refresh-error',
        position: 'bottom-center',
        duration: 4000,
      });
    }
  }, [refreshError]);

  // Open deep-linked task or project when navigated from the navbar NotificationCenter.
  useEffect(() => {
    if (loading) return;
    const linkedTaskId = searchParams.get('taskId');
    const linkedProjectId = searchParams.get('projectId');
    if (linkedTaskId) {
      setSelectedTaskId(linkedTaskId);
      const next = new URLSearchParams(searchParams);
      next.delete('taskId');
      setSearchParams(next, { replace: true });
    } else if (linkedProjectId) {
      navigateView('project-details', { projectId: linkedProjectId });
      const next = new URLSearchParams(searchParams);
      next.delete('projectId');
      setSearchParams(next, { replace: true });
    }
  }, [loading, searchParams, setSearchParams, setSelectedTaskId, navigateView]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => getEntityId(t) === selectedTaskId) || null : null),
    [selectedTaskId, tasks],
  );

  const openCreateTask = (options = {}) => {
    setTaskModalState({ mode: 'create', task: null, ...options });
  };

  const openEditTask = (task) => {
    setSelectedTaskId(null);
    setTaskModalState({ mode: 'edit', task });
  };

  const handleTaskFormSubmit = async (payload) => {
    if (taskModalState?.mode === 'edit' && taskModalState.task) {
      await updateTask(getEntityId(taskModalState.task), payload);
    } else {
      await createTask(payload);
    }
    setTaskModalState(null);
  };

  const handleProjectFormSubmit = async (payload) => {
    if (projectModalState?.mode === 'edit' && projectModalState.project) {
      await updateProject(getEntityId(projectModalState.project), payload);
    } else {
      await createProject(payload);
    }
    setProjectModalState(null);
  };

  const canDeleteSelectedTask =
    selectedTask && (isOrgManager || getEntityId(selectedTask.createdBy) === getEntityId(user));

  const renderContent = () => {
    if (loading) {
      return (
        <div className="py-20 text-center">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-500">Loading {moduleName} workspace...</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center max-w-lg mx-auto my-8">
          <h3 className="text-base font-bold text-rose-800">Unable to load workspace</h3>
          <p className="text-sm text-rose-700 mt-1">{error}</p>
          <button
            type="button"
            onClick={loadAll}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      );
    }

    switch (activeView) {
      case 'projects':
        return (
          <ProjectsView
            onCreateProject={() => setProjectModalState({ mode: 'create', project: null })}
            onEditProject={(project) => setProjectModalState({ mode: 'edit', project })}
          />
        );
      case 'project-details':
        return (
          <ProjectDetailsView
            projectId={selectedProjectId || ''}
            onEditProject={(project) => setProjectModalState({ mode: 'edit', project })}
            onCreateTaskForProject={(projectId) => openCreateTask({ initialProjectId: projectId })}
          />
        );
      case 'dashboard':
      default:
        return (
          <TasksDashboard
            onQuickCreateProject={() => setProjectModalState({ mode: 'create', project: null })}
            onCreateTask={(status) => openCreateTask({ initialStatus: status })}
            onCreateTaskOnDate={(dateStr) => openCreateTask({ initialDueDate: dateStr })}
          />
        );
    }
  };

  return (
    <div className="min-h-[calc(100vh-57px)] bg-slate-50">
      {/* Main Content */}
      <main className="flex-1 p-5 lg:p-8 max-w-7xl w-full mx-auto">
        {renderContent()}
      </main>

      {/* Modals */}
      {taskModalState && (
        <TaskFormModal
          task={taskModalState.task}
          initialStatus={taskModalState.initialStatus || 'todo'}
          initialProjectId={taskModalState.initialProjectId || ''}
          initialDueDate={taskModalState.initialDueDate || ''}
          projects={projects}
          users={users}
          onSubmit={handleTaskFormSubmit}
          onClose={() => setTaskModalState(null)}
        />
      )}

      {selectedTask && (
        <TaskDetailsModal
          task={selectedTask}
          projects={projects}
          users={users}
          canDelete={Boolean(canDeleteSelectedTask)}
          onUpdate={updateTask}
          onDelete={async (id) => {
            await deleteTask(id);
            setSelectedTaskId(null);
          }}
          onAddComment={addTaskComment}
          onTaskChanged={upsertTaskLocal}
          onEditRequest={openEditTask}
          onOpenProject={(projectId) => {
            setSelectedTaskId(null);
            navigateView('project-details', { projectId });
          }}
          onClose={() => setSelectedTaskId(null)}
        />
      )}

      {projectModalState && (
        <ProjectFormModal
          project={projectModalState.project}
          onSubmit={handleProjectFormSubmit}
          onClose={() => setProjectModalState(null)}
        />
      )}
    </div>
  );
}

TasksWorkspaceShell.propTypes = {
  moduleName: PropTypes.string,
};

export default function Tasks({ moduleName = 'Tasks' }) {
  return (
    <TasksStoreProvider>
      <TasksWorkspaceShell moduleName={moduleName} />
    </TasksStoreProvider>
  );
}

Tasks.propTypes = {
  moduleName: PropTypes.string,
};
