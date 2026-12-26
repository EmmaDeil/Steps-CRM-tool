import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTasksStore } from '../store/tasksStoreContext';
import { PRIORITY_META, getEntityId } from '../utils/taskHelpers';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CalendarView({ tasks, projects, onCreateTaskOnDate }) {
  const { setSelectedTaskId, navigateView } = useTasksStore();
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDayOfWeek = new Date(year, month, 1).getDay();
  const todayKey = dayKey(new Date());

  const eventsByDay = useMemo(() => {
    const map = new Map();
    const pushEvent = (key, event) => {
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(event);
    };

    for (const task of tasks) {
      if (!task.dueDate) continue;
      const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
      pushEvent(dayKey(task.dueDate), {
        id: `task-${getEntityId(task)}`,
        type: 'task',
        title: task.title,
        color: task.status === 'done' ? '#10b981' : priority.dot,
        entityId: getEntityId(task),
        subtitle: task.status.replace('-', ' '),
      });
    }

    for (const project of projects) {
      if (!project.endDate) continue;
      pushEvent(dayKey(project.endDate), {
        id: `proj-${getEntityId(project)}`,
        type: 'project',
        title: project.name,
        color: project.color || '#8b5cf6',
        entityId: getEntityId(project),
        subtitle: 'Project target date',
      });
    }

    return map;
  }, [tasks, projects]);

  const selectedEvents = eventsByDay.get(selectedDay) || [];

  const cells = [];
  for (let i = 0; i < startDayOfWeek; i += 1) {
    cells.push(<div key={`empty-${i}`} className="min-h-[92px] bg-slate-50/50 border border-slate-100" />);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const events = eventsByDay.get(key) || [];
    const isToday = key === todayKey;
    const isSelected = key === selectedDay;

    cells.push(
      <button
        key={key}
        type="button"
        onClick={() => setSelectedDay(key)}
        className={`min-h-[92px] p-2 border text-left align-top transition-colors ${
          isSelected
            ? 'border-indigo-500 bg-indigo-50/40'
            : 'border-slate-100 bg-white hover:bg-slate-50'
        }`}
      >
        <div className="flex items-center justify-between mb-1">
          <span
            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
              isToday ? 'bg-indigo-600 text-white' : 'text-slate-700'
            }`}
          >
            {day}
          </span>
        </div>
        <div className="space-y-1">
          {events.slice(0, 3).map((ev) => (
            <div
              key={ev.id}
              className="truncate rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
              style={{ backgroundColor: ev.color }}
              title={ev.title}
            >
              {ev.type === 'project' ? `▸ ${ev.title}` : ev.title}
            </div>
          ))}
          {events.length > 3 && (
            <div className="text-[10px] text-slate-500 font-medium">+{events.length - 3} more</div>
          )}
        </div>
      </button>,
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {MONTH_NAMES[month]} {year}
          </h1>
          <p className="text-sm text-slate-500">Task due dates and project milestones across your workspace.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCurrentDate(now);
              setSelectedDay(dayKey(now));
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Today
          </button>
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
            className="p-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
            className="p-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <div className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
            {DAY_NAMES.map((day) => (
              <div key={day} className="py-2 text-center text-xs font-semibold text-slate-500">
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">{cells}</div>
        </div>

        {/* Selected day sidebar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm h-fit space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">{selectedDay}</h3>
            <button
              type="button"
              onClick={() => onCreateTaskOnDate(selectedDay)}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Task
            </button>
          </div>

          {selectedEvents.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No deadlines on this date.</p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    if (ev.type === 'task') setSelectedTaskId(ev.entityId);
                    else navigateView('project-details', { projectId: ev.entityId });
                  }}
                  className="w-full rounded-xl border border-slate-200 p-3 text-left hover:border-indigo-300 transition-colors flex items-start gap-2.5"
                >
                  <span
                    className="mt-1 h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: ev.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{ev.title}</p>
                    <p className="text-xs text-slate-500 capitalize">{ev.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

CalendarView.propTypes = {
  tasks: PropTypes.array.isRequired,
  projects: PropTypes.array.isRequired,
  onCreateTaskOnDate: PropTypes.func.isRequired,
};
