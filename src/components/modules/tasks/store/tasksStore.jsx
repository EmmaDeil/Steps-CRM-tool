import React, { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import PropTypes from 'prop-types';
import { TasksStoreContext } from './tasksStoreContext';
import { useAuth } from '../../../../context/useAuth';
import {
  organizationsAPI,
  projectsAPI,
  tasksAPI,
  workspaceUsersAPI,
} from '../../../../services/tasksApi';
import { handleError, successMessages } from '../utils/errorHandler';
import { getEntityId, resolveOrgRole } from '../utils/taskHelpers';
import { useTasksToast } from '../hooks/useTasksToast';

const initialState = {
  organization: null,
  tasks: [],
  projects: [],
  users: [],
  loading: true,
  error: null,
  refreshError: null,
  activeView: 'dashboard',
  selectedProjectId: null,
  selectedTaskId: null,
  filters: {
    priority: [],
    assignee: [],
    projectId: [],
    search: '',
  },
};

async function fetchWorkspaceData() {
  const [organization, tasks, projects, users] = await Promise.all([
    organizationsAPI.getCurrent(),
    tasksAPI.getAll(),
    projectsAPI.getAll(),
    workspaceUsersAPI.getAll(),
  ]);
  return {
    organization,
    tasks: Array.isArray(tasks) ? tasks : [],
    projects: Array.isArray(projects) ? projects : [],
    users: Array.isArray(users) ? users : [],
  };
}

function recomputeProjectsFromTasks(projects, tasks) {
  const counts = new Map();
  for (const task of tasks) {
    const pid = getEntityId(task.projectId);
    if (!pid) continue;
    const entry = counts.get(pid) || { total: 0, done: 0 };
    entry.total += 1;
    if (task.status === 'done') entry.done += 1;
    counts.set(pid, entry);
  }
  return projects.map((project) => {
    const pid = getEntityId(project);
    const stat = counts.get(pid);
    if (!stat) return { ...project, tasksCount: 0, completedTasks: 0 };
    return { ...project, tasksCount: stat.total, completedTasks: stat.done };
  });
}

function reducer(state, action) {
  switch (action.type) {
    case 'BOOTSTRAP_START':
      return { ...state, loading: true, error: null };
    case 'BOOTSTRAP_SUCCESS':
    case 'REFRESH_SUCCESS':
      return {
        ...state,
        loading: false,
        error: null,
        refreshError: null,
        organization: action.payload.organization,
        tasks: action.payload.tasks,
        projects: action.payload.projects,
        users: action.payload.users,
      };
    case 'BOOTSTRAP_ERROR':
      return { ...state, loading: false, error: action.payload };
    case 'REFRESH_ERROR':
      return { ...state, refreshError: action.payload };
    case 'SET_VIEW':
      return {
        ...state,
        activeView: action.payload.view,
        selectedProjectId:
          action.payload.projectId !== undefined ? action.payload.projectId : state.selectedProjectId,
        selectedTaskId:
          action.payload.taskId !== undefined ? action.payload.taskId : state.selectedTaskId,
      };
    case 'SET_SELECTED_TASK':
      return { ...state, selectedTaskId: action.payload };
    case 'SET_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.payload } };
    case 'RESET_FILTERS':
      return { ...state, filters: initialState.filters };
    case 'SET_TASKS':
      return {
        ...state,
        tasks: action.payload,
        projects: recomputeProjectsFromTasks(state.projects, action.payload),
      };
    case 'UPSERT_TASK': {
      const id = getEntityId(action.payload);
      const exists = state.tasks.some((t) => getEntityId(t) === id);
      const nextTasks = exists
        ? state.tasks.map((t) => (getEntityId(t) === id ? action.payload : t))
        : [action.payload, ...state.tasks];
      return {
        ...state,
        tasks: nextTasks,
        projects: recomputeProjectsFromTasks(state.projects, nextTasks),
      };
    }
    case 'REMOVE_TASK': {
      const nextTasks = state.tasks.filter((t) => getEntityId(t) !== action.payload);
      return {
        ...state,
        tasks: nextTasks,
        projects: recomputeProjectsFromTasks(state.projects, nextTasks),
        selectedTaskId: state.selectedTaskId === action.payload ? null : state.selectedTaskId,
      };
    }
    case 'UPSERT_PROJECT': {
      const id = getEntityId(action.payload);
      const exists = state.projects.some((p) => getEntityId(p) === id);
      const nextProjects = exists
        ? state.projects.map((p) => (getEntityId(p) === id ? action.payload : p))
        : [action.payload, ...state.projects];
      return { ...state, projects: nextProjects };
    }
    case 'REMOVE_PROJECT': {
      const nextProjects = state.projects.filter((p) => getEntityId(p) !== action.payload);
      const nextTasks = state.tasks.map((t) =>
        getEntityId(t.projectId) === action.payload ? { ...t, projectId: null, project: '' } : t,
      );
      return {
        ...state,
        projects: nextProjects,
        tasks: nextTasks,
        selectedProjectId:
          state.selectedProjectId === action.payload ? null : state.selectedProjectId,
      };
    }
    default:
      return state;
  }
}

export function TasksStoreProvider({ children }) {
  const { user } = useAuth();
  const toast = useTasksToast();
  const [state, dispatch] = useReducer(reducer, initialState);
  const revision = useRef(0);
  const pendingMutations = useRef(0);
  const refreshing = useRef(false);
  const refreshQueued = useRef(false);

  const orgRole = useMemo(() => resolveOrgRole(user), [user]);
  const isOrgAdmin = orgRole === 'admin';
  const isOrgManager = orgRole === 'admin' || orgRole === 'manager';

  const loadAll = useCallback(async () => {
    dispatch({ type: 'BOOTSTRAP_START' });
    try {
      dispatch({
        type: 'BOOTSTRAP_SUCCESS',
        payload: await fetchWorkspaceData(),
      });
    } catch (err) {
      dispatch({ type: 'BOOTSTRAP_ERROR', payload: handleError(err, 'Load Workspace') });
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const refreshAll = useCallback(async function refreshWorkspace() {
    if (pendingMutations.current || refreshing.current) {
      refreshQueued.current = true;
      return;
    }

    refreshing.current = true;
    refreshQueued.current = false;
    const startedAtRevision = revision.current;
    try {
      const workspace = await fetchWorkspaceData();
      // Do not overwrite local edits with data fetched before a mutation finished.
      if (startedAtRevision === revision.current && !pendingMutations.current) {
        dispatch({
          type: 'REFRESH_SUCCESS',
          payload: workspace,
        });
      } else {
        refreshQueued.current = true;
      }
    } catch (err) {
      dispatch({ type: 'REFRESH_ERROR', payload: handleError(err, 'Refresh Workspace') });
    } finally {
      refreshing.current = false;
      if (refreshQueued.current && !pendingMutations.current) refreshWorkspace();
    }
  }, []);

  useEffect(() => {
    if (state.loading || state.error) return undefined;
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') refreshAll();
    };
    const intervalId = window.setInterval(refreshIfVisible, 60000);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    window.addEventListener('tasks:refresh', refreshAll);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      window.removeEventListener('tasks:refresh', refreshAll);
    };
  }, [state.loading, state.error, refreshAll]);

  const withMutation = useCallback(async (operation) => {
    pendingMutations.current += 1;
    revision.current += 1;
    try {
      return await operation();
    } finally {
      pendingMutations.current -= 1;
      revision.current += 1;
      if (!pendingMutations.current && refreshQueued.current) refreshAll();
    }
  }, [refreshAll]);

  const createTask = useCallback((payload) => withMutation(async () => {
    try {
      const created = await tasksAPI.create(payload);
      dispatch({ type: 'UPSERT_TASK', payload: created });
      toast.showSuccess(successMessages.taskCreated);
      return created;
    } catch (err) {
      toast.showError(handleError(err, 'Create Task'));
      throw err;
    }
  }), [toast, withMutation]);

  const updateTask = useCallback((id, payload) => withMutation(async () => {
    const previous = state.tasks.find((t) => getEntityId(t) === id);
    if (previous) {
      dispatch({ type: 'UPSERT_TASK', payload: { ...previous, ...payload } });
    }
    try {
      const updated = await tasksAPI.update(id, payload);
      dispatch({ type: 'UPSERT_TASK', payload: updated });
      toast.showSuccess(successMessages.taskUpdated);
      return updated;
    } catch (err) {
      if (previous) dispatch({ type: 'UPSERT_TASK', payload: previous });
      toast.showError(handleError(err, 'Update Task'));
      throw err;
    }
  }), [state.tasks, toast, withMutation]);

  // Optimistic Kanban move with automatic rollback on API failure.
  const moveTask = useCallback((id, newStatus, position) => withMutation(async () => {
    const previous = state.tasks.find((t) => getEntityId(t) === id);
    if (!previous || previous.status === newStatus) return previous;

    dispatch({ type: 'UPSERT_TASK', payload: { ...previous, status: newStatus } });
    try {
      const updated = await tasksAPI.move(id, newStatus, position);
      dispatch({ type: 'UPSERT_TASK', payload: updated });
      return updated;
    } catch (err) {
      dispatch({ type: 'UPSERT_TASK', payload: previous });
      toast.showError(handleError(err, 'Move Task'));
      throw err;
    }
  }), [state.tasks, toast, withMutation]);

  const deleteTask = useCallback((id) => withMutation(async () => {
    const previous = state.tasks;
    dispatch({ type: 'REMOVE_TASK', payload: id });
    try {
      await tasksAPI.delete(id);
      toast.showSuccess(successMessages.taskDeleted);
    } catch (err) {
      dispatch({ type: 'SET_TASKS', payload: previous });
      toast.showError(handleError(err, 'Delete Task'));
      throw err;
    }
  }), [state.tasks, toast, withMutation]);

  const addTaskComment = useCallback((taskId, text) => withMutation(async () => {
    try {
      const updated = await tasksAPI.addComment(taskId, text);
      dispatch({ type: 'UPSERT_TASK', payload: updated });
      toast.showSuccess(successMessages.commentAdded);
      return updated;
    } catch (err) {
      toast.showError(handleError(err, 'Add Comment'));
      throw err;
    }
  }), [toast, withMutation]);

  const upsertTaskLocal = useCallback((task) => {
    revision.current += 1;
    dispatch({ type: 'UPSERT_TASK', payload: task });
  }, []);

  const createProject = useCallback((payload) => withMutation(async () => {
    try {
      const created = await projectsAPI.create(payload);
      dispatch({ type: 'UPSERT_PROJECT', payload: created });
      toast.showSuccess(successMessages.projectCreated);
      return created;
    } catch (err) {
      toast.showError(handleError(err, 'Create Project'));
      throw err;
    }
  }), [toast, withMutation]);

  const updateProject = useCallback((id, payload) => withMutation(async () => {
    try {
      const updated = await projectsAPI.update(id, payload);
      dispatch({ type: 'UPSERT_PROJECT', payload: updated });
      toast.showSuccess(successMessages.projectUpdated);
      return updated;
    } catch (err) {
      toast.showError(handleError(err, 'Update Project'));
      throw err;
    }
  }), [toast, withMutation]);

  const deleteProject = useCallback((id) => withMutation(async () => {
    try {
      await projectsAPI.delete(id);
      dispatch({ type: 'REMOVE_PROJECT', payload: id });
      toast.showSuccess(successMessages.projectDeleted);
    } catch (err) {
      toast.showError(handleError(err, 'Delete Project'));
      throw err;
    }
  }), [toast, withMutation]);

  const upsertProjectLocal = useCallback((project) => {
    revision.current += 1;
    dispatch({ type: 'UPSERT_PROJECT', payload: project });
  }, []);

  const navigateView = useCallback((view, options = {}) => {
    dispatch({ type: 'SET_VIEW', payload: { view, ...options } });
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      user,
      orgRole,
      isOrgAdmin,
      isOrgManager,
      loadAll,
      navigateView,
      setSelectedTaskId: (id) => dispatch({ type: 'SET_SELECTED_TASK', payload: id }),
      setFilters: (filters) => dispatch({ type: 'SET_FILTERS', payload: filters }),
      resetFilters: () => dispatch({ type: 'RESET_FILTERS' }),
      createTask,
      updateTask,
      moveTask,
      deleteTask,
      addTaskComment,
      upsertTaskLocal,
      createProject,
      updateProject,
      deleteProject,
      upsertProjectLocal,
    }),
    [
      state,
      user,
      orgRole,
      isOrgAdmin,
      isOrgManager,
      loadAll,
      navigateView,
      createTask,
      updateTask,
      moveTask,
      deleteTask,
      addTaskComment,
      upsertTaskLocal,
      createProject,
      updateProject,
      deleteProject,
      upsertProjectLocal,
    ],
  );

  return <TasksStoreContext.Provider value={value}>{children}</TasksStoreContext.Provider>;
}

TasksStoreProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
