export const normalizeApiError = (error, fallback = 'An unexpected error occurred. Please try again.') => {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  return (
    error.serverData?.error ||
    error.serverData?.message ||
    error.response?.data?.error ||
    error.response?.data?.message ||
    error.message ||
    fallback
  );
};

export const handleError = (error, context = '') => {
  const message = normalizeApiError(error);
  if (import.meta.env.DEV) {
    console.error(`[Tasks${context ? ` - ${context}` : ''}]`, error);
  }
  return message;
};

export const successMessages = {
  taskCreated: 'Task created successfully',
  taskUpdated: 'Task updated successfully',
  taskDeleted: 'Task deleted',
  taskMoved: 'Task status updated',
  commentAdded: 'Comment posted',
  attachmentUploaded: 'Attachment uploaded',
  attachmentRemoved: 'Attachment removed',
  projectCreated: 'Project created successfully',
  projectUpdated: 'Project updated successfully',
  projectDeleted: 'Project deleted',
  memberUpdated: 'Team member updated',
  memberDeactivated: 'Team member deactivated',
  organizationUpdated: 'Workspace settings saved',
  avatarUpdated: 'Avatar updated',
};

export const errorMessages = {
  fileTooLarge: 'File size must be less than 5MB',
  invalidFileType: 'Unsupported file type selected',
  fieldsRequired: 'Please complete all required fields',
};
