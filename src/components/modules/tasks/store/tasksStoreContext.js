  import { createContext, useContext } from 'react';

export const TasksStoreContext = createContext(null);

export function useTasksStore() {
  const ctx = useContext(TasksStoreContext);
  if (!ctx) throw new Error('useTasksStore must be used inside TasksStoreProvider');
  return ctx;
}
