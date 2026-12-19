import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, resolveDatePreferences } from './dateFormat.js';

test('formats the same instant in each supported date format', () => {
  const value = '2026-03-04T10:30:00Z';
  assert.equal(formatDate(value, { dateFormat: 'DD/MM/YYYY', timezone: 'UTC' }), '04/03/2026');
  assert.equal(formatDate(value, { dateFormat: 'MM/DD/YYYY', timezone: 'UTC' }), '03/04/2026');
  assert.equal(formatDate(value, { dateFormat: 'YYYY-MM-DD', timezone: 'UTC' }), '2026-03-04');
});

test('applies the timezone to timestamps', () => {
  const value = '2026-03-04T23:30:00Z';
  assert.equal(formatDate(value, { dateFormat: 'YYYY-MM-DD', timezone: 'Africa/Lagos' }), '2026-03-05');
  assert.equal(formatDate(value, { dateFormat: 'YYYY-MM-DD', timezone: 'America/Los_Angeles' }), '2026-03-04');
});

test('includes a 12-hour time when requested', () => {
  assert.equal(
    formatDate('2026-03-04T13:05:00Z', { dateFormat: 'YYYY-MM-DD', timezone: 'UTC', withTime: true }),
    '2026-03-04 01:05 PM',
  );
  assert.equal(
    formatDate('2026-03-04T00:07:00Z', { dateFormat: 'YYYY-MM-DD', timezone: 'UTC', withTime: true }),
    '2026-03-04 12:07 AM',
  );
});

test('calendar-only dates are never shifted by timezone', () => {
  assert.equal(formatDate('2026-03-04', { dateFormat: 'DD/MM/YYYY', timezone: 'Pacific/Auckland' }), '04/03/2026');
});

test('empty and invalid values produce an empty string', () => {
  assert.equal(formatDate(null), '');
  assert.equal(formatDate(''), '');
  assert.equal(formatDate('not a date'), '');
});

test('personal preference wins over the organization default', () => {
  const resolved = resolveDatePreferences(
    { dateFormat: 'YYYY-MM-DD', timezone: 'Europe/London' },
    { dateFormat: 'DD/MM/YYYY', timezone: 'Africa/Lagos' },
  );
  assert.deepEqual(resolved, { dateFormat: 'YYYY-MM-DD', timezone: 'Europe/London' });
});

test('unset or legacy-default personal values follow the organization', () => {
  const org = { dateFormat: 'DD/MM/YYYY', timezone: 'Africa/Lagos' };
  assert.deepEqual(resolveDatePreferences({}, org), org);
  assert.deepEqual(resolveDatePreferences({ dateFormat: '', timezone: '' }, org), org);
  assert.deepEqual(resolveDatePreferences({ dateFormat: 'MM/DD/YYYY', timezone: 'UTC' }, org), org);
});

test('falls back to safe defaults when nothing valid is configured', () => {
  assert.deepEqual(resolveDatePreferences(null, { dateFormat: 'bad', timezone: 'Not/AZone' }), {
    dateFormat: 'MM/DD/YYYY',
    timezone: undefined,
  });
});
