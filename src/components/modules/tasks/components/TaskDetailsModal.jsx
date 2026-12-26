import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { X, Paperclip, Send, Trash2, Download, UserPlus, Edit3 } from 'lucide-react';
import { filesAPI, tasksAPI } from '../../../../services/tasksApi';
import { useTasksToast } from '../hooks/useTasksToast';
import { handleError, successMessages, errorMessages } from '../utils/errorHandler';
import {
  MAX_UPLOAD_BYTES,
  PRIORITY_META,
  TASK_COLUMNS,
  formatFileSize,
  formatRelativeTime,
  formatShortDate,
  getAssigneeOptions,
  getEntityId,
  getUserDisplayName,
  getUserInitials,
} from '../utils/taskHelpers';

export default function TaskDetailsModal({
  task,
  projects = [],
  users = [],
  canDelete = false,
  onUpdate,
  onDelete,
  onAddComment,
  onTaskChanged,
  onEditRequest,
  onOpenProject,
  onClose,
}) {
  const toast = useTasksToast();
  const fileInputRef = useRef(null);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showCollabPicker, setShowCollabPicker] = useState(false);

  const taskId = getEntityId(task);
  const projectId = getEntityId(task.projectId);
  const projectName = task.projectId?.name || task.project ||
    projects.find((project) => getEntityId(project) === projectId)?.name;
  const collaborators = Array.isArray(task.collaborators) ? task.collaborators : [];
  const comments = Array.isArray(task.comments) ? task.comments : [];
  const attachments = Array.isArray(task.attachments) ? task.attachments : [];
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;

  const availableUsers = users.filter(
    (u) =>
      u.status !== 'Inactive' &&
      !collaborators.some((c) => getEntityId(c) === getEntityId(u)),
  );

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    setPostingComment(true);
    try {
      await onAddComment(taskId, text);
      setCommentText('');
    } finally {
      setPostingComment(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_UPLOAD_BYTES) {
      toast.showError(errorMessages.fileTooLarge);
      return;
    }

    setUploading(true);
    try {
      const uploaded = await filesAPI.upload(file, 'attachment', taskId);
      const updated = await tasksAPI.addAttachment(taskId, uploaded.id || uploaded._id);
      onTaskChanged(updated);
      toast.showSuccess(successMessages.attachmentUploaded);
    } catch (err) {
      toast.showError(handleError(err, 'Upload Attachment'));
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAttachment = async (fileId) => {
    try {
      const updated = await tasksAPI.removeAttachment(taskId, fileId);
      onTaskChanged(updated);
      toast.showSuccess(successMessages.attachmentRemoved);
    } catch (err) {
      toast.showError(handleError(err, 'Remove Attachment'));
    }
  };

  const handleAddCollaborator = async (userId) => {
    try {
      const updated = await tasksAPI.addCollaborator(taskId, userId);
      onTaskChanged(updated);
      setShowCollabPicker(false);
      toast.showSuccess('Collaborator added');
    } catch (err) {
      toast.showError(handleError(err, 'Add Collaborator'));
    }
  };

  const handleRemoveCollaborator = async (userId) => {
    try {
      const updated = await tasksAPI.removeCollaborator(taskId, userId);
      onTaskChanged(updated);
      toast.showSuccess('Collaborator removed');
    } catch (err) {
      toast.showError(handleError(err, 'Remove Collaborator'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${priority.className}`}>
                {priority.label}
              </span>
              {projectId ? (
                <button
                  type="button"
                  aria-label={`Open project ${projectName || 'details'}`}
                  onClick={() => onOpenProject(projectId)}
                  className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                >
                  {projectName || 'View project'}
                </button>
              ) : projectName ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {projectName}
                </span>
              ) : null}
            </div>
            <h2 className="text-xl font-bold text-slate-900">{task.title}</h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEditRequest(task)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(taskId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Main column */}
          <div className="md:col-span-2 space-y-6">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Description
              </h4>
              <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {task.description || 'No description provided.'}
              </p>
            </div>

            {/* Attachments */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Attachments ({attachments.length})
                </h4>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  {uploading ? 'Uploading...' : 'Attach File'}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              {attachments.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No files attached yet (max 5MB).</p>
              ) : (
                <div className="space-y-2">
                  {attachments.map((att) => {
                    const attId = getEntityId(att.fileId);
                    return (
                      <div
                        key={attId || att.name}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{att.name}</p>
                          <p className="text-[11px] text-slate-500">{formatFileSize(att.size)}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={filesAPI.getDownloadUrl(att.url || attId)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white"
                            title="Download"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(attId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white"
                            title="Remove attachment"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Comments */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
                Comments ({comments.length})
              </h4>

              <div className="space-y-3 mb-4">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No comments yet. Start the discussion below.</p>
                ) : (
                  comments.map((comment, idx) => (
                    <div key={comment._id || idx} className="flex gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                        {getUserInitials(comment.user)}
                      </div>
                      <div className="flex-1 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-slate-800">
                            {getUserDisplayName(comment.user)}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatRelativeTime(comment.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 whitespace-pre-wrap">{comment.text}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleCommentSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={postingComment || !commentText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Post
                </button>
              </form>
            </div>
          </div>

          {/* Sidebar metadata */}
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/70">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Status
                </label>
                <select
                  value={task.status}
                  onChange={(e) => onUpdate(taskId, { status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {TASK_COLUMNS.map((col) => (
                    <option key={col.id} value={col.id}>{col.title}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Priority
                </label>
                <select
                  value={task.priority}
                  onChange={(e) => onUpdate(taskId, { priority: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Assignee
                </label>
                <select
                  value={getEntityId(task.assignee)}
                  onChange={(e) => onUpdate(taskId, { assignee: e.target.value || null })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Unassigned</option>
                  {getAssigneeOptions(users, task.assignee).map((option) => (
                    <option key={option.id} value={option.id} disabled={option.disabled}>{option.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Due Date</p>
                <p className="text-sm text-slate-800 mt-0.5">
                  {task.dueDate ? formatShortDate(task.dueDate) : 'Not set'}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Created By</p>
                <p className="text-sm text-slate-800 mt-0.5">{getUserDisplayName(task.createdBy)}</p>
              </div>
            </div>

            {/* Collaborators */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Collaborators
                </h5>
                <button
                  type="button"
                  onClick={() => setShowCollabPicker((prev) => !prev)}
                  className="p-1 rounded-md text-indigo-600 hover:bg-indigo-50"
                  title="Add collaborator"
                >
                  <UserPlus className="w-4 h-4" />
                </button>
              </div>

              {showCollabPicker && (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {availableUsers.length === 0 ? (
                    <p className="p-2 text-xs text-slate-400">No more members available</p>
                  ) : (
                    availableUsers.map((u) => (
                      <button
                        key={getEntityId(u)}
                        type="button"
                        onClick={() => handleAddCollaborator(getEntityId(u))}
                        className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-indigo-50 flex items-center gap-2"
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold">
                          {getUserInitials(u)}
                        </span>
                        <span className="truncate">{getUserDisplayName(u)}</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {collaborators.length === 0 ? (
                <p className="text-xs text-slate-400">No collaborators yet</p>
              ) : (
                <div className="space-y-1.5">
                  {collaborators.map((collab) => (
                    <div key={getEntityId(collab)} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">
                          {getUserInitials(collab)}
                        </span>
                        <span className="truncate text-slate-700">{getUserDisplayName(collab)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCollaborator(getEntityId(collab))}
                        className="text-slate-400 hover:text-rose-600"
                        title="Remove"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

TaskDetailsModal.propTypes = {
  task: PropTypes.object.isRequired,
  projects: PropTypes.array,
  users: PropTypes.array,
  canDelete: PropTypes.bool,
  onUpdate: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onAddComment: PropTypes.func.isRequired,
  onTaskChanged: PropTypes.func.isRequired,
  onEditRequest: PropTypes.func.isRequired,
  onOpenProject: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
