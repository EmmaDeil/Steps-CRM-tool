// Offline attendance actions are kept on the device and replayed in order once the API is reachable.
const keyFor = (userId) => `attendanceQueue:${userId}`;
const archiveKeyFor = (userId) => `attendanceQueueArchive:${userId}`;
const flushing = new Map();

export function readQueue(userId) {
  const items = JSON.parse(localStorage.getItem(keyFor(userId)) || '[]');
  if (!Array.isArray(items)) throw new Error('Invalid offline attendance queue');
  return items;
}

function writeQueue(userId, items) {
  if (items.length === 0) localStorage.removeItem(keyFor(userId));
  else localStorage.setItem(keyFor(userId), JSON.stringify(items));
}

export function archiveQueueItem(userId, itemId) {
  const items = readQueue(userId);
  const item = items.find((entry) => entry.id === itemId);
  if (!item) throw new Error('Offline action no longer exists');
  const archive = JSON.parse(localStorage.getItem(archiveKeyFor(userId)) || '[]');
  if (!Array.isArray(archive)) throw new Error('Invalid offline attendance archive');
  if (!archive.some((entry) => entry.id === itemId)) {
    localStorage.setItem(archiveKeyFor(userId), JSON.stringify([...archive, item]));
  }
  const remaining = items.filter((entry) => entry.id !== itemId);
  writeQueue(userId, remaining);
  return remaining;
}

// Rejected items remain on the device so they can be used for a correction request.
export function flushQueue(userId, attendanceApi) {
  if (flushing.has(userId)) return flushing.get(userId);
  const promise = (async () => {
    const result = { synced: 0, rejected: [], remaining: readQueue(userId) };
    for (const item of readQueue(userId)) {
      try {
        if (item.type === 'checkin') {
          await attendanceApi.create({ location: item.location, clientTimestamp: item.clientTimestamp, clientRequestId: item.id, legacyUserId: userId });
        } else if (item.type === 'checkout') {
          await attendanceApi.checkOut({ clientTimestamp: item.clientTimestamp, clientRequestId: item.id, legacyUserId: userId });
        } else {
          result.rejected.push({ item, message: 'Unknown offline action.' });
          break;
        }
        result.synced += 1;
      } catch (error) {
        const status = error.response?.status;
        if (!status || status === 401 || status === 429 || status >= 500) break;
        result.rejected.push({ item, message: error.serverData?.message || 'The server rejected this offline action.' });
        break;
      }
      writeQueue(userId, readQueue(userId).filter((queued) => queued.id !== item.id));
    }
    result.remaining = readQueue(userId);
    return result;
  })().finally(() => {
    flushing.delete(userId);
  });
  flushing.set(userId, promise);
  return promise;
}
