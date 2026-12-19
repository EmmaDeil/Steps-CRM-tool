export function formatCheckedInDuration(checkInTime, now) {
  if (typeof checkInTime !== 'string' || !checkInTime) return null;
  const start = new Date(checkInTime).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(now)) return null;

  const totalSeconds = Math.max(0, Math.floor((now - start) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h ${minutes}m ${seconds}s`;
}
