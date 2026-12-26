import { useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ListTodo,
  FolderKanban,
  ArrowRight,
} from 'lucide-react';
import { useTasksStore } from '../store/tasksStoreContext';
import TaskBoardView from './TaskBoardView';
import {
  PRIORITY_META,
  formatShortDate,
  getDueState,
  getEntityId,
  getUserDisplayName,
} from '../utils/taskHelpers';

export default function TasksDashboard({ onQuickCreateProject, onCreateTask, onCreateTaskOnDate }) {
  const { user, tasks, projects, navigateView, setSelectedTaskId, isOrgManager } =
    useTasksStore();
  const boardRef = useRef(null);
  const [viewMode, setViewMode] = useState(() => {
    const saved = localStorage.getItem('tasksBoardViewMode');
    return ['grid', 'list', 'calendar'].includes(saved) ? saved : 'grid';
  });

  const changeViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem('tasksBoardViewMode', mode);
  };

  const stats = useMemo(() => {
    const userId = getEntityId(user);
    const today = new Date().toDateString();
    const now = Date.now();
    const weekAhead = now + 7 * 24 * 60 * 60 * 1000;

    const myTasks = tasks.filter((t) => getEntityId(t.assignee) === userId);
    const completedToday = tasks.filter(
      (t) => t.status === 'done' && t.updatedAt && new Date(t.updatedAt).toDateString() === today,
    );
    const dueSoon = tasks.filter((t) => {
      if (!t.dueDate || t.status === 'done') return false;
      const due = new Date(t.dueDate).getTime();
      return due >= now && due <= weekAhead;
    });
    const overdue = tasks.filter((t) => getDueState(t.dueDate, t.status) === 'overdue');

    return {
      myTasks: myTasks.length,
      myActive: myTasks.filter((t) => t.status !== 'done').length,
      completedToday: completedToday.length,
      dueSoon: dueSoon.length,
      overdue: overdue.length,
      total: tasks.length,
      activeProjects: projects.filter((p) => p.status === 'active').length,
    };
  }, [tasks, projects, user]);

  const recentTasks = useMemo(
    () =>
      [...tasks]
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime(),
        )
        .slice(0, 5),
    [tasks],
  );

  const upcomingDeadlines = useMemo(
    () =>
      [...tasks]
        .filter((t) => t.dueDate && t.status !== 'done')
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
        .slice(0, 5),
    [tasks],
  );

  const cards = [
    {
      label: 'My Tasks',
      value: stats.myTasks,
      sub: `${stats.myActive} active`,
      icon: ListTodo,
      tone: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'Completed Today',
      value: stats.completedToday,
      sub: stats.completedToday > 0 ? 'Great momentum' : 'Ready to ship',
      icon: CheckCircle2,
      tone: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Due This Week',
      value: stats.dueSoon,
      sub: `${stats.overdue} overdue`,
      icon: stats.overdue > 0 ? AlertTriangle : Clock,
      tone: stats.overdue > 0 ? 'text-rose-600 bg-rose-50' : 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Active Projects',
      value: stats.activeProjects,
      sub: `${stats.total} team tasks`,
      icon: FolderKanban,
      tone: 'text-blue-600 bg-blue-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back{user?.firstName ? `, ${user.firstName}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {isOrgManager && (
            <button
              type="button"
              onClick={onQuickCreateProject}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FolderKanban className="w-4 h-4" />
              New Project
            </button>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const CardIcon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</span>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}>
                  <CardIcon className="w-4 h-4" />
                </span>
              </div>
              <div className="text-3xl font-bold text-slate-900">{card.value}</div>
              <div className="text-xs text-slate-500 mt-1">{card.sub}</div>
            </div>
          );
        })}
      </div>

      <div ref={boardRef}>
        <TaskBoardView
          onCreateTask={onCreateTask}
          onCreateTaskOnDate={onCreateTaskOnDate}
          viewMode={viewMode}
          onViewModeChange={changeViewMode}
        />
      </div>

      {/* Recent & Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Recent Tasks</h2>
          </div>
          {recentTasks.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No tasks yet. Create your first task to get started.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTasks.map((task) => {
                const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
                return (
                  <button
                    key={getEntityId(task)}
                    type="button"
                    onClick={() => setSelectedTaskId(getEntityId(task))}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{task.title}</p>
                      <p className="text-xs text-slate-500 capitalize">
                        {task.status.replace('-', ' ')} &middot; {getUserDisplayName(task.assignee)}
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

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Upcoming Deadlines</h2>
            <button
              type="button"
              onClick={() => {
                changeViewMode('calendar');
                boardRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Calendar <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No upcoming deadlines scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingDeadlines.map((task) => {
                const state = getDueState(task.dueDate, task.status);
                return (
                  <button
                    key={getEntityId(task)}
                    type="button"
                    onClick={() => setSelectedTaskId(getEntityId(task))}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{task.title}</p>
                      <p className="text-xs text-slate-500">{getUserDisplayName(task.assignee)}</p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        state === 'overdue'
                          ? 'text-rose-600'
                          : state === 'soon'
                            ? 'text-amber-600'
                            : 'text-slate-600'
                      }`}
                    >
                      {formatShortDate(task.dueDate)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Project progress snapshot */}
      {projects.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Project Progress</h2>
            <button
              type="button"
              onClick={() => navigateView('projects')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {projects.slice(0, 3).map((project) => {
              const total = project.tasksCount || 0;
              const done = project.completedTasks || 0;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              return (
                <button
                  key={getEntityId(project)}
                  type="button"
                  onClick={() => navigateView('project-details', { projectId: getEntityId(project) })}
                  className="text-left rounded-xl border border-slate-200 p-4 hover:border-indigo-300 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{project.name}</span>
                    <span className="text-xs font-semibold text-slate-600">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: project.color || '#3b82f6' }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2">{done} of {total} tasks completed</p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

TasksDashboard.propTypes = {
  onQuickCreateProject: PropTypes.func.isRequired,
  onCreateTask: PropTypes.func.isRequired,
  onCreateTaskOnDate: PropTypes.func.isRequired,
};
