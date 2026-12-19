import { API_BASE_URL } from './apiConfig';

// status: 'online' | 'offline' (no network) | 'unreachable' (network up, API down)
const HEALTH_TIMEOUT_MS = 5000;
const RECOVERY_POLL_MS = 10000;
const REFRESH_EVENT = 'connectivity:restored';

let status = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online';
let pollTimer = null;
let checking = null;
const listeners = new Set();

function setStatus(next) {
  if (next === status) return;
  const previous = status;
  status = next;
  listeners.forEach((listener) => listener());
  if (next === 'online') {
    stopPolling();
    if (previous !== 'online') window.dispatchEvent(new Event(REFRESH_EVENT));
  } else {
    startPolling();
  }
}

function startPolling() {
  if (pollTimer) return;
  pollTimer = window.setInterval(checkNow, RECOVERY_POLL_MS);
}

function stopPolling() {
  if (!pollTimer) return;
  window.clearInterval(pollTimer);
  pollTimer = null;
}

// The health endpoint reports an unavailable database with a non-success status.
export function checkNow() {
  if (checking) return checking;
  if (navigator.onLine === false) {
    setStatus('offline');
    return Promise.resolve(status);
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  checking = fetch(`${API_BASE_URL}/api/health`, { cache: 'no-store', signal: controller.signal })
    .then((response) => setStatus(response.ok ? 'online' : 'unreachable'))
    .catch(() => setStatus(navigator.onLine === false ? 'offline' : 'unreachable'))
    .finally(() => {
      window.clearTimeout(timer);
      checking = null;
    })
    .then(() => status);
  return checking;
}

// Called by the API layer when a request fails without any server response.
export function reportRequestFailure() {
  if (status !== 'online') return;
  if (navigator.onLine === false) setStatus('offline');
  else checkNow();
}

// Called by the API layer when any response arrives from the server.
export function reportRequestSuccess() {
  if (status !== 'online') setStatus('online');
}

export const getStatus = () => status;
export const isOnline = () => status === 'online';

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function onRestored(callback) {
  window.addEventListener(REFRESH_EVENT, callback);
  return () => window.removeEventListener(REFRESH_EVENT, callback);
}

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => setStatus('offline'));
  window.addEventListener('online', () => {
    // The browser says the network is back; confirm the API itself is reachable.
    if (status !== 'online') setStatus('unreachable');
    checkNow();
  });
  if (status === 'offline') startPolling();
}
