import PropTypes from 'prop-types';
import { Calendar, MessageSquare, Paperclip, Trash2, FolderKanban } from 'lucide-react';
import {
  PRIORITY_META,
  TASK_COLUMNS,
  formatShortDate,
  getDueState,
  getEntityId,
  getUserDisplayName,
  getUserInitials,
} from '../utils/taskHelpers';

export default function TaskCard({
  task,
  onOpen,
  onMove,
  onDelete,
  canDelete = false,
  viewMode = 'grid',
}) {
  const taskId = getEntityId(task);
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
  const dueState = getDueState(task.dueDate, task.status);
  const projectLabel = task.projectId?.name || task.project || '';
  const projectColor = task.projectId?.color || '#6366f1';
  const commentCount = Array.isArray(task.comments) ? task.comments.length : 0;
  const attachmentCount = Array.isArray(task.attachments) ? task.attachments.length : 0;

  const dueClasses =
    dueState === 'overdue'
      ? 'text-rose-600 font-semibold'
      : dueState === 'soon'
        ? 'text-amber-600 font-medium'
        : 'text-slate-500';

  if (viewMode === 'list') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(task)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(task);
          }
        }}
        className="group flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-indigo-300 hover:shadow-sm transition-all cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm font-semibold text-slate-900 truncate">{task.title}</h4>
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${priority.className}`}>
              {priority.label}
            </span>
            {projectLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: projectColor }} />
                {projectLabel}
              </span>
            )}
          </div>
          {task.description && (
            <p className="text-xs text-slate-500 mt-0.5 truncate">{task.description}</p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {task.dueDate && (
            <span className={`inline-flex items-center gap-1 text-xs ${dueClasses}`}>
              <Calendar className="w-3.5 h-3.5" />
              {formatShortDate(task.dueDate)}
            </span>
          )}
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="w-3.5 h-3.5" />
              {commentCount}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="w-3.5 h-3.5" />
              {attachmentCount}
            </span>
          </div>
          <select
            aria-label="Move task status"
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onMove(taskId, e.target.value);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {TASK_COLUMNS.map((col) => (
              <option key={col.id} value={col.id}>
                {col.title}
              </option>
            ))}
          </select>
          <span
            title={getUserDisplayName(task.assignee)}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700"
          >
            {getUserInitials(task.assignee)}
          </span>
          {canDelete && (
            <button
              type="button"
              aria-label="Delete task"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(taskId);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(task);
        }
      }}
      className="group rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${priority.className}`}>
          {priority.label}
        </span>
        <div className="flex items-center gap-1">
          <select
            aria-label="Change task status"
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              onMove(taskId, e.target.value);
            }}
            className="rounded border border-transparent hover:border-slate-200 bg-transparent hover:bg-slate-50 px-1 py-0.5 text-[11px] text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            {TASK_COLUMNS.map((col) => (
              <option key={col.id} value={col.id}>
                {col.title}
              </option>
            ))}
          </select>
          {canDelete && (
            <button
              type="button"
              aria-label="Delete task"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(taskId);
              }}
              className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <h4 className="text-sm font-semibold text-slate-900 leading-snug mb-1">{task.title}</h4>
      {task.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mb-2.5">{task.description}</p>
      )}

      {projectLabel && (
        <div className="inline-flex items-center gap-1.5 rounded-md bg-slate-50 border border-slate-100 px-2 py-0.5 text-[11px] text-slate-600 mb-2.5">
          <FolderKanban className="w-3 h-3" style={{ color: projectColor }} />
          <span className="truncate max-w-[160px]">{projectLabel}</span>
        </div>
      )}

      {Array.isArray(task.tags) && task.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2.5">
          {task.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
        <div className="flex items-center gap-2.5 text-[11px] text-slate-400">
          {task.dueDate && (
            <span className={`inline-flex items-center gap-1 ${dueClasses}`}>
              <Calendar className="w-3 h-3" />
              {formatShortDate(task.dueDate)}
            </span>
          )}
          {commentCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="w-3 h-3" />
              {commentCount}
            </span>
          )}
          {attachmentCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="w-3 h-3" />
              {attachmentCount}
            </span>
          )}
        </div>
        <span
          title={getUserDisplayName(task.assignee)}
          className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700 shrink-0"
        >
          {getUserInitials(task.assignee)}
        </span>
      </div>
    </div>
  );
}

TaskCard.propTypes = {
  task: PropTypes.object.isRequired,
  onOpen: PropTypes.func.isRequired,
  onMove: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  canDelete: PropTypes.bool,
  viewMode: PropTypes.oneOf(['grid', 'list']),
};
