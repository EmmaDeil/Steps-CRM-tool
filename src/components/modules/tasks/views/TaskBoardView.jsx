import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { LayoutGrid, List, CalendarDays, Plus, Filter, Search } from 'lucide-react';
import { useTasksStore } from '../store/tasksStoreContext';
import TaskCard from '../components/TaskCard';
import CalendarView from './CalendarView';
import {
  PRIORITY_META,
  TASK_COLUMNS,
  countTaskFilterOptions,
  filterTaskList,
  getEntityId,
  getUserDisplayName,
} from '../utils/taskHelpers';

const EMPTY_FILTERS = { priority: [], assignee: [], projectId: [] };

export default function TaskBoardView({ onCreateTask, onCreateTaskOnDate, viewMode, onViewModeChange }) {
  const {
    tasks,
    projects,
    users,
    filters,
    setFilters,
    moveTask,
    deleteTask,
    setSelectedTaskId,
    isOrgManager,
    user,
  } = useTasksStore();

  const [showFilters, setShowFilters] = useState(false);
  const [popoverOffset, setPopoverOffset] = useState(0);
  const [arrowOffset, setArrowOffset] = useState(0);
  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS);
  const [clearSearch, setClearSearch] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);
  const filterRef = useRef(null);
  const filterButtonRef = useRef(null);
  const filterPopoverRef = useRef(null);
  const filterId = useId();

  useEffect(() => {
    if (!showFilters) return undefined;
    const handlePointerDown = (event) => {
      if (!filterRef.current?.contains(event.target)) setShowFilters(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowFilters(false);
        filterButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showFilters]);

  useLayoutEffect(() => {
    if (!showFilters) return undefined;
    const updatePosition = () => {
      const left = filterRef.current.getBoundingClientRect().left;
      const width = filterPopoverRef.current.getBoundingClientRect().width;
      const clampedLeft = Math.max(16, Math.min(left, window.innerWidth - 16 - width));
      setPopoverOffset(clampedLeft - left);
      setArrowOffset(left - clampedLeft + filterButtonRef.current.offsetWidth / 2);
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [showFilters]);

  const nextView = {
    grid: { id: 'list', label: 'List', icon: List },
    list: { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    calendar: { id: 'grid', label: 'Board', icon: LayoutGrid },
  }[viewMode];
  const NextViewIcon = nextView.icon;

  const filteredTasks = useMemo(() => filterTaskList(tasks, filters), [tasks, filters]);

  const filterCounts = useMemo(
    () => countTaskFilterOptions(tasks, draftFilters, clearSearch ? '' : filters.search),
    [tasks, draftFilters, filters.search, clearSearch],
  );

  const filterGroups = [
    {
      key: 'priority',
      label: 'Priority',
      options: ['low', 'medium', 'high', 'urgent'].map((id) => ({
        id,
        label: PRIORITY_META[id].label,
        color: PRIORITY_META[id].dot,
      })),
    },
    {
      key: 'assignee',
      label: 'Assignee',
      options: users.map((item) => ({ id: getEntityId(item), label: getUserDisplayName(item) })),
    },
    {
      key: 'projectId',
      label: 'Project',
      options: projects.map((item) => ({ id: getEntityId(item), label: item.name, color: item.color })),
    },
  ];

  const canDeleteTask = (task) =>
    isOrgManager || getEntityId(task.createdBy) === getEntityId(user);

  const hasActiveFilters =
    filters.priority.length > 0 ||
    filters.assignee.length > 0 ||
    filters.projectId.length > 0 ||
    Boolean(filters.search);

  const hasDraftFilters = Object.values(draftFilters).some((values) => values.length > 0);

  const toggleFilters = () => {
    if (!showFilters) {
      setDraftFilters({
        priority: filters.priority,
        assignee: filters.assignee,
        projectId: filters.projectId,
      });
      setClearSearch(false);
    }
    setShowFilters((open) => !open);
  };

  const toggleFilterOption = (key, value) => {
    setDraftFilters((previous) => ({
      ...previous,
      [key]: previous[key].includes(value)
        ? previous[key].filter((item) => item !== value)
        : [...previous[key], value],
    }));
  };

  const applyFilters = () => {
    setFilters({ ...draftFilters, ...(clearSearch ? { search: '' } : {}) });
    setShowFilters(false);
    filterButtonRef.current?.focus();
  };

  const handleDrop = async (e, columnId) => {
    e.preventDefault();
    setDragOverColumn(null);
    const id = draggedTaskId || e.dataTransfer.getData('text/plain');
    setDraggedTaskId(null);
    if (!id) return;
    await moveTask(id, columnId);
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Task Board</h1>
          <p className="text-sm text-slate-500">{filteredTasks.length} task(s) matching current view</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ search: e.target.value })}
              placeholder="Search tasks..."
              className="rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div ref={filterRef} className="relative">
            <button
              ref={filterButtonRef}
              type="button"
              aria-expanded={showFilters}
              aria-controls={showFilters ? filterId : undefined}
              onClick={toggleFilters}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                hasActiveFilters
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Filter className="w-4 h-4" />
              Filter
            </button>

            {showFilters && (
              <div
                ref={filterPopoverRef}
                id={filterId}
                role="group"
                aria-label="Task filters"
                style={{ left: popoverOffset }}
                className="absolute top-full z-30 mt-3 w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white shadow-xl"
              >
                <span
                  aria-hidden="true"
                  style={{ left: arrowOffset }}
                  className="absolute -top-1.5 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-slate-200 bg-white"
                />
                <div className="max-h-[min(60vh,26rem)] overflow-y-auto px-4 py-2">
                  {filterGroups.map((group) => (
                    <fieldset key={group.key} className="border-0 border-b border-slate-100 py-3 last:border-b-0">
                      <legend className="float-left w-full pb-1 text-xs font-semibold text-slate-500">{group.label}</legend>
                      <div className="clear-both">
                        {group.options.length === 0 ? (
                          <p className="py-2 text-sm text-slate-400">No {group.label.toLowerCase()}s available</p>
                        ) : group.options.map((option) => (
                          <label key={option.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-2 text-sm text-slate-800 hover:bg-slate-50">
                            <input
                              type="checkbox"
                              checked={draftFilters[group.key].includes(option.id)}
                              onChange={() => toggleFilterOption(group.key, option.id)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            {option.color && (
                              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: option.color }} />
                            )}
                            <span className="min-w-0 flex-1 truncate font-medium">{option.label}</span>
                            <span className="text-xs text-slate-400">{filterCounts[group.key].get(option.id) || 0}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                  <button
                    type="button"
                    disabled={!hasDraftFilters && (clearSearch || !filters.search)}
                    onClick={() => {
                      setDraftFilters(EMPTY_FILTERS);
                      setClearSearch(true);
                    }}
                    className="text-sm font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-40"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={applyFilters}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label={`Switch to ${nextView.label} view`}
            onClick={() => onViewModeChange(nextView.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <NextViewIcon className="w-4 h-4" />
            {nextView.label}
          </button>

          <button
            type="button"
            onClick={() => onCreateTask('todo')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Add Task
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <CalendarView
          tasks={filteredTasks}
          projects={filters.projectId.length === 0 ? projects : projects.filter((project) => filters.projectId.includes(getEntityId(project)))}
          onCreateTaskOnDate={onCreateTaskOnDate}
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-[repeat(4,minmax(240px,1fr))] gap-4 items-start overflow-x-auto pb-2">
          {TASK_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            const isOver = dragOverColumn === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverColumn(col.id);
                }}
                onDragLeave={() => setDragOverColumn(null)}
                onDrop={(e) => handleDrop(e, col.id)}
                className={`rounded-2xl border border-slate-200 border-t-4 ${col.accent} bg-slate-50/70 p-3 min-h-[260px] transition-colors ${
                  isOver ? 'ring-2 ring-indigo-400 bg-indigo-50/40' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <h3 className="text-sm font-bold text-slate-800">{col.title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${col.badge}`}>
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Add task to ${col.title}`}
                    onClick={() => onCreateTask(col.id)}
                    className="p-1 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-white"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((task) => {
                    const tid = getEntityId(task);
                    return (
                      <div
                        key={tid}
                        draggable
                        onDragStart={(e) => {
                          setDraggedTaskId(tid);
                          e.dataTransfer.setData('text/plain', tid);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverColumn(null);
                        }}
                      >
                        <TaskCard
                          task={task}
                          onOpen={(t) => setSelectedTaskId(getEntityId(t))}
                          onMove={moveTask}
                          onDelete={deleteTask}
                          canDelete={canDeleteTask(task)}
                          viewMode="grid"
                        />
                      </div>
                    );
                  })}
                  {colTasks.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-400">
                      Drop tasks here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
              No tasks match your filters.
            </div>
          ) : (
            filteredTasks.map((task) => (
              <TaskCard
                key={getEntityId(task)}
                task={task}
                onOpen={(t) => setSelectedTaskId(getEntityId(t))}
                onMove={moveTask}
                onDelete={deleteTask}
                canDelete={canDeleteTask(task)}
                viewMode="list"
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

TaskBoardView.propTypes = {
  onCreateTask: PropTypes.func.isRequired,
  onCreateTaskOnDate: PropTypes.func.isRequired,
  viewMode: PropTypes.oneOf(['grid', 'list', 'calendar']).isRequired,
  onViewModeChange: PropTypes.func.isRequired,
};
