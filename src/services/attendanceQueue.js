// Old actions remain available for manual reconciliation.
const keyFor = (userId) => `attendanceQueue:${userId}`;
const archiveKeyFor = (userId) => `attendanceQueueArchive:${userId}`;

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
