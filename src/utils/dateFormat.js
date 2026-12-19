// Shared date formatting driven by System Settings.
// Precedence: the user's own preference, then the organization default.

export const DATE_FORMATS = ['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'];
export const DEFAULT_DATE_FORMAT = 'MM/DD/YYYY';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (value) => String(value).padStart(2, '0');

export const isValidTimezone = (value) => {
  if (!value || typeof value !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

// Accounts created before personal preferences became optional have the old
// stored defaults (UTC + MM/DD/YYYY); treat that pair as "not chosen".
const isLegacyDefault = (personal) =>
  personal?.timezone === 'UTC' && personal?.dateFormat === DEFAULT_DATE_FORMAT;

export function resolveDatePreferences(personal, org) {
  const own = isLegacyDefault(personal) ? {} : personal || {};
  const dateFormat = [own.dateFormat, org?.dateFormat].find((value) => DATE_FORMATS.includes(value))
    || DEFAULT_DATE_FORMAT;
  const timezone = [own.timezone, org?.timezone].find(isValidTimezone) || undefined;
  return { dateFormat, timezone };
}

const formatterCache = new Map();
const partsFormatter = (timeZone) => {
  const key = timeZone || 'local';
  if (!formatterCache.has(key)) {
    formatterCache.set(
      key,
      new Intl.DateTimeFormat('en-GB', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    );
  }
  return formatterCache.get(key);
};

const compose = (dateFormat, year, month, day) => {
  if (dateFormat === 'DD/MM/YYYY') return `${day}/${month}/${year}`;
  if (dateFormat === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
  return `${month}/${day}/${year}`;
};

// Returns '' for empty or invalid values so callers can fall back to their own placeholder.
export function formatDate(value, { dateFormat = DEFAULT_DATE_FORMAT, timezone, withTime = false } = {}) {
  if (value === null || value === undefined || value === '') return '';

  // Calendar-only values (YYYY-MM-DD) have no time zone; never shift them.
  if (typeof value === 'string' && CALENDAR_DATE.test(value)) {
    const [year, month, day] = value.split('-');
    return compose(dateFormat, year, month, day);
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const parts = Object.fromEntries(
    partsFormatter(timezone).formatToParts(date).map((part) => [part.type, part.value]),
  );
  const text = compose(dateFormat, parts.year, parts.month, parts.day);
  if (!withTime) return text;

  const hour = Number(parts.hour);
  return `${text} ${pad(hour % 12 || 12)}:${parts.minute} ${hour < 12 ? 'AM' : 'PM'}`;
}
