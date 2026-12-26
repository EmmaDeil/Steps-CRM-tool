export const TASK_COLUMNS = [
  { id: 'todo', title: 'To Do', badge: 'bg-slate-100 text-slate-700', accent: 'border-t-slate-400', dot: 'bg-slate-400' },
  { id: 'in-progress', title: 'In Progress', badge: 'bg-blue-50 text-blue-700', accent: 'border-t-blue-500', dot: 'bg-blue-500' },
  { id: 'review', title: 'Review', badge: 'bg-purple-50 text-purple-700', accent: 'border-t-purple-500', dot: 'bg-purple-500' },
  { id: 'done', title: 'Done', badge: 'bg-emerald-50 text-emerald-700', accent: 'border-t-emerald-500', dot: 'bg-emerald-500' },
];

export const PRIORITY_META = {
  low: { label: 'Low', className: 'bg-slate-100 text-slate-600 border-slate-200', dot: '#64748b' },
  medium: { label: 'Medium', className: 'bg-blue-50 text-blue-700 border-blue-200', dot: '#3b82f6' },
  high: { label: 'High', className: 'bg-amber-50 text-amber-700 border-amber-200', dot: '#f59e0b' },
  urgent: { label: 'Urgent', className: 'bg-rose-50 text-rose-700 border-rose-200', dot: '#ef4444' },
};

export const PROJECT_STATUS_META = {
  planning: { label: 'Planning', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  active: { label: 'Active', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'on-hold': { label: 'On Hold', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'Completed', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  archived: { label: 'Archived', className: 'bg-gray-100 text-gray-600 border-gray-200' },
};

export const PROJECT_COLORS = [
  '#3b82f6',
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const ALLOWED_UPLOAD_EXTENSIONS = [
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.pdf', '.txt', '.csv', '.json',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip',
];

export function resolveOrgRole(user) {
  const explicit = String(user?.organizationRole || '').trim().toLowerCase();
  if (['admin', 'manager', 'member'].includes(explicit)) return explicit;
  const crmRole = String(user?.role || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (crmRole === 'admin' || crmRole === 'securityadmin') return 'admin';
  if (crmRole === 'editor') return 'manager';
  return 'member';
}

export function getEntityId(entity) {
  if (!entity) return '';
  if (typeof entity === 'string') return entity;
  return String(entity._id || entity.id || '');
}

function matchesTaskSearch(task, search) {
  const query = String(search || '').trim().toLowerCase();
  if (!query) return true;
  const text = `${task.title || ''} ${task.description || ''} ${task.project || ''} ${(task.tags || []).join(' ')}`.toLowerCase();
  return text.includes(query);
}

const matchesSelection = (selected, value) => selected.length === 0 || selected.includes(value);

export function filterTaskList(tasks, filters) {
  return tasks.filter((task) =>
    matchesSelection(filters.priority, task.priority) &&
    matchesSelection(filters.assignee, getEntityId(task.assignee)) &&
    matchesSelection(filters.projectId, getEntityId(task.projectId)) &&
    matchesTaskSearch(task, filters.search),
  );
}

export function countTaskFilterOptions(tasks, filters, search) {
  const counts = { priority: new Map(), assignee: new Map(), projectId: new Map() };
  const increment = (map, key) => {
    if (key) map.set(key, (map.get(key) || 0) + 1);
  };
  for (const task of tasks) {
    if (!matchesTaskSearch(task, search)) continue;
    const assignee = getEntityId(task.assignee);
    const projectId = getEntityId(task.projectId);
    if (matchesSelection(filters.assignee, assignee) && matchesSelection(filters.projectId, projectId)) {
      increment(counts.priority, task.priority);
    }
    if (matchesSelection(filters.priority, task.priority) && matchesSelection(filters.projectId, projectId)) {
      increment(counts.assignee, assignee);
    }
    if (matchesSelection(filters.priority, task.priority) && matchesSelection(filters.assignee, assignee)) {
      increment(counts.projectId, projectId);
    }
  }
  return counts;
}

export function getUserDisplayName(user) {
  if (!user) return 'Unassigned';
  if (typeof user === 'string') return user;
  return (
    user.fullName ||
    user.name ||
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    user.email ||
    'Unknown'
  );
}

export function getAssigneeOptions(users, currentAssignee) {
  const options = users
    .filter((user) =>
      user.employee &&
      String(user.status).toLowerCase() !== 'inactive' &&
      !['inactive', 'terminated'].includes(String(user.employee.status).toLowerCase()),
    )
    .map((user) => ({
      id: getEntityId(user),
      name: getUserDisplayName(user.employee),
    }));
  const currentId = getEntityId(currentAssignee);
  if (currentId && !options.some((option) => option.id === currentId)) {
    const currentUser = users.find((user) => getEntityId(user) === currentId) || currentAssignee;
    options.push({ id: currentId, name: `${getUserDisplayName(currentUser)} (current assignee)`, disabled: true });
  }
  return options;
}

export function getUserInitials(user) {
  const name = getUserDisplayName(user);
  if (name === 'Unassigned') return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatShortDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRelativeTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatShortDate(value);
}

export function formatFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function getDueState(dueDate, status) {
  if (!dueDate || status === 'done') return 'normal';
  const due = new Date(dueDate).getTime();
  const now = Date.now();
  if (due < now) return 'overdue';
  if (due - now <= 48 * 60 * 60 * 1000) return 'soon';
  return 'normal';
}

export function toDateInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}
