import { useSyncExternalStore } from 'react';
import { getStatus, subscribe } from '../services/connectivity';

export function useConnectivity() {
  return useSyncExternalStore(subscribe, getStatus);
}
