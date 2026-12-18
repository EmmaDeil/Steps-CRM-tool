// Offline attendance actions are kept on the device and replayed in order once the API is reachable.
const keyFor = (userId) => `attendanceQueue:${userId}`;
let flushing = null;

export function readQueue(userId) {
  try {
    const items = JSON.parse(localStorage.getItem(keyFor(userId)) || '[]');
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function writeQueue(userId, items) {
  if (items.length === 0) localStorage.removeItem(keyFor(userId));
  else localStorage.setItem(keyFor(userId), JSON.stringify(items));
}

export function enqueue(userId, type, location) {
  const item = {
    id: crypto.randomUUID(),
    type,
    clientTimestamp: new Date().toISOString(),
    ...(type === 'checkin' && { location }),
  };
  const items = [...readQueue(userId), item];
  writeQueue(userId, items);
  return items;
}

// Returns { synced, rejected: [{ item, message }], remaining }. Network and server failures stop the replay and keep the rest queued.
export function flushQueue(userId, attendanceApi) {
  if (flushing) return flushing;
  flushing = (async () => {
    const result = { synced: 0, rejected: [], remaining: readQueue(userId) };
    for (const item of readQueue(userId)) {
      try {
        if (item.type === 'checkin') {
          await attendanceApi.create({ location: item.location, clientTimestamp: item.clientTimestamp, clientRequestId: item.id });
        } else {
          await attendanceApi.checkOut({ clientTimestamp: item.clientTimestamp });
        }
        result.synced += 1;
      } catch (error) {
        const status = error.response?.status;
        if (!status || status === 401 || status === 429 || status >= 500) break;
        result.rejected.push({ item, message: error.serverData?.message || 'The server rejected this offline action.' });
      }
      writeQueue(userId, readQueue(userId).filter((queued) => queued.id !== item.id));
    }
    result.remaining = readQueue(userId);
    return result;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
