import { useMemo } from 'react';
import { toast } from 'react-hot-toast';

export function useTasksToast() {
  return useMemo(
    () => ({
      showSuccess: (message) => toast.success(message),
      showError: (message) => toast.error(message),
      showInfo: (message) => toast(message),
      showWarning: (message) => toast(message, { icon: '⚠️' }),
    }),
    [],
  );
}
