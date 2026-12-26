// @ts-check
import api from './api';
import { API_BASE_URL } from './apiConfig';

/**
 * @typedef {'admin' | 'manager' | 'member'} OrgRole
 * @typedef {'todo' | 'in-progress' | 'review' | 'done'} TaskStatus
 * @typedef {'low' | 'medium' | 'high' | 'urgent'} TaskPriority
 * @typedef {'planning' | 'active' | 'on-hold' | 'completed' | 'archived'} ProjectStatus
 *
 * @typedef {Object} OrganizationDTO
 * @property {string} id
 * @property {string} name
 * @property {string} domain
 * @property {'free' | 'pro' | 'enterprise'} plan
 * @property {{ defaultTaskStatus: TaskStatus, reminderLeadHours: number }} settings
 *
 * @typedef {Object} WorkspaceUserDTO
 * @property {string} id
 * @property {string} _id
 * @property {string} name
 * @property {string} fullName
 * @property {string} email
 * @property {OrgRole} role
 * @property {string} status
 * @property {string | null} avatar
 * @property {number} [tasksCount]
 *
 * @typedef {Object} ProjectDTO
 * @property {string} _id
 * @property {string} name
 * @property {string} description
 * @property {string} color
 * @property {ProjectStatus} status
 * @property {string | null} startDate
 * @property {string | null} endDate
 * @property {number} tasksCount
 * @property {number} completedTasks
 *
 * @typedef {Object} TaskDTO
 * @property {string} _id
 * @property {string} title
 * @property {string} description
 * @property {TaskStatus} status
 * @property {TaskPriority} priority
 * @property {string | null} dueDate
 * @property {string} project
 * @property {string | ProjectDTO | null} projectId
 * @property {WorkspaceUserDTO | null} assignee
 * @property {WorkspaceUserDTO[]} collaborators
 * @property {string[]} tags
 * @property {Array<{ fileId: string, name: string, mimeType: string, size: number, url: string }>} attachments
 * @property {Array<{ _id?: string, user: WorkspaceUserDTO, text: string, createdAt: string }>} comments
 */

const unwrap = (response) => (response && typeof response === 'object' && 'data' in response ? response.data : response);

export const workspaceAuthAPI = {
  /** @param {{ organizationName: string, domain: string, firstName: string, lastName: string, email: string, password: string, plan?: 'free' | 'pro' | 'enterprise' }} payload */
  registerOrganization: async (payload) => unwrap(await api.post('/api/auth/organization/register', payload)),
  /** @param {string} token */
  validateResetToken: async (token) => api.get(`/api/auth/reset-password/validate/${encodeURIComponent(token)}`),
  /** @param {string} token @param {string} newPassword */
  resetPassword: async (token, newPassword) => api.post('/api/auth/reset-password', { token, newPassword }),
};

export const organizationsAPI = {
  getCurrent: async () => unwrap(await api.get('/api/organizations/current')),
  /** @param {{ name?: string, settings?: Partial<OrganizationDTO['settings']> }} payload */
  updateCurrent: async (payload) => unwrap(await api.put('/api/organizations/current', payload)),
  /** @param {string} organizationId */
  getUsers: async (organizationId) => unwrap(await api.get(`/api/organizations/${organizationId}/users`)),
};

export const projectsAPI = {
  /** @param {{ search?: string, status?: string }} [params] */
  getAll: async (params = {}) => unwrap(await api.get('/api/projects', { params })),
  /** @param {string} id */
  getById: async (id) => unwrap(await api.get(`/api/projects/${id}`)),
  /** @param {Partial<ProjectDTO>} payload */
  create: async (payload) => unwrap(await api.post('/api/projects', payload)),
  /** @param {string} id @param {Partial<ProjectDTO>} payload */
  update: async (id, payload) => unwrap(await api.put(`/api/projects/${id}`, payload)),
  /** @param {string} id */
  delete: async (id) => api.delete(`/api/projects/${id}`),
  /** @param {string} id @param {string} userId */
  addCollaborator: async (id, userId) => unwrap(await api.post(`/api/projects/${id}/collaborators`, { userId })),
  /** @param {string} id @param {string} userId */
  removeCollaborator: async (id, userId) => unwrap(await api.delete(`/api/projects/${id}/collaborators/${userId}`)),
};

export const tasksAPI = {
  /** @param {{ status?: string, priority?: string, assignee?: string, projectId?: string, search?: string }} [params] */
  getAll: async (params = {}) => unwrap(await api.get('/api/tasks', { params })),
  getSummary: async () => unwrap(await api.get('/api/tasks/summary')),
  /** @param {string} id */
  getById: async (id) => unwrap(await api.get(`/api/tasks/${id}`)),
  /** @param {Record<string, unknown>} payload */
  create: async (payload) => unwrap(await api.post('/api/tasks', payload)),
  /** @param {string} id @param {Record<string, unknown>} payload */
  update: async (id, payload) => unwrap(await api.put(`/api/tasks/${id}`, payload)),
  /** @param {string} id @param {TaskStatus} status @param {number} [position] */
  move: async (id, status, position) => unwrap(await api.patch(`/api/tasks/${id}/status`, { status, position })),
  /** @param {string} id */
  delete: async (id) => api.delete(`/api/tasks/${id}`),
  /** @param {string} id @param {string} text */
  addComment: async (id, text) => unwrap(await api.post(`/api/tasks/${id}/comments`, { text })),
  /** @param {string} id @param {string} fileId */
  addAttachment: async (id, fileId) => unwrap(await api.post(`/api/tasks/${id}/attachments`, { fileId })),
  /** @param {string} id @param {string} fileId */
  removeAttachment: async (id, fileId) => unwrap(await api.delete(`/api/tasks/${id}/attachments/${fileId}`)),
  /** @param {string} id @param {string} userId */
  addCollaborator: async (id, userId) => unwrap(await api.post(`/api/tasks/${id}/collaborators`, { userId })),
  /** @param {string} id @param {string} userId */
  removeCollaborator: async (id, userId) => unwrap(await api.delete(`/api/tasks/${id}/collaborators/${userId}`)),
};

export const filesAPI = {
  /** @param {File} file @param {'avatar' | 'attachment' | 'document'} [fileType] @param {string} [taskId] */
  upload: async (file, fileType = 'attachment', taskId) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileType', fileType);
    if (taskId) formData.append('taskId', taskId);
    return unwrap(
      await api.post('/api/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }),
    );
  },
  /** @param {string} [fileType] */
  getAll: async (fileType) => unwrap(await api.get('/api/files', { params: fileType ? { fileType } : {} })),
  /** @param {string} id */
  delete: async (id) => api.delete(`/api/files/${id}`),
  /** @param {string} urlOrId */
  getDownloadUrl: (urlOrId) => {
    if (!urlOrId) return '';
    const path = String(urlOrId).startsWith('/api/') ? urlOrId : `/api/files/${urlOrId}`;
    return `${API_BASE_URL}${path}`;
  },
};

export const workspaceUsersAPI = {
  getAll: async () => unwrap(await api.get('/api/workspace-users')),
  /** @param {string} id @param {Record<string, unknown>} payload */
  update: async (id, payload) => unwrap(await api.put(`/api/workspace-users/${id}`, payload)),
  /** @param {string} id */
  deactivate: async (id) => api.delete(`/api/workspace-users/${id}`),
  /** @param {string} fileId */
  setAvatar: async (fileId) => unwrap(await api.post('/api/workspace-users/avatar', { fileId })),
};

export const taskNotificationsAPI = {
  /** @param {{ unreadOnly?: boolean, limit?: number, skip?: number, category?: string }} [params] */
  getAll: async (params = {}) => api.get('/api/notifications', { params }),
  getUnreadCount: async () => api.get('/api/notifications/unread-count', { params: { category: 'tasks' } }),
  /** @param {string} id */
  markAsRead: async (id) => api.put(`/api/notifications/${id}/read`),
  markAllAsRead: async () => api.put('/api/notifications/mark-all-read?category=tasks'),
  /** @param {string} id @param {'complete' | 'dismiss' | 'read'} action */
  performAction: async (id, action) => api.put(`/api/notifications/${id}/action`, { action }),
  /** @param {string} id */
  delete: async (id) => api.delete(`/api/notifications/${id}`),
};

export default {
  auth: workspaceAuthAPI,
  organizations: organizationsAPI,
  projects: projectsAPI,
  tasks: tasksAPI,
  files: filesAPI,
  users: workspaceUsersAPI,
  notifications: taskNotificationsAPI,
};
