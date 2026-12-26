import test from 'node:test';
import assert from 'node:assert/strict';
import { countTaskFilterOptions, filterTaskList, getAssigneeOptions } from './taskHelpers.js';

const tasks = [
  { title: 'Launch design', priority: 'high', assignee: { _id: 'a' }, projectId: 'p1', tags: ['web'] },
  { title: 'Launch review', priority: 'low', assignee: 'b', projectId: { _id: 'p1' }, tags: [] },
  { title: 'Other work', priority: 'urgent', assignee: 'a', projectId: 'p2', tags: [] },
  { title: 'Unassigned work', priority: 'low', assignee: null, projectId: null, tags: [] },
];

test('task filters combine multiple choices within and across groups', () => {
  const filters = { priority: ['low', 'high'], assignee: ['a', 'b'], projectId: ['p1'], search: 'LAUNCH' };
  assert.deepEqual(filterTaskList(tasks, filters).map((task) => task.title), ['Launch design', 'Launch review']);
  assert.equal(filterTaskList(tasks, { ...filters, search: 'missing' }).length, 0);
  assert.equal(filterTaskList(tasks, { priority: [], assignee: [], projectId: [], search: '' }).length, 4);
});

test('filter counts honor search and other groups without hiding alternatives in their own group', () => {
  const filters = { priority: ['high'], assignee: ['a'], projectId: ['p1'] };
  const counts = countTaskFilterOptions(tasks, filters, 'launch');
  assert.equal(counts.priority.get('high'), 1);
  assert.equal(counts.priority.get('low'), undefined);
  assert.equal(counts.assignee.get('a'), 1);
  assert.equal(counts.projectId.get('p1'), 1);

  const alternatives = countTaskFilterOptions(tasks, { ...filters, assignee: [] }, 'launch');
  assert.equal(alternatives.priority.get('low'), 1);
  assert.equal(alternatives.priority.get('high'), 1);
});

test('assignee options use linked employee names and preserve an ineligible current assignee', () => {
  const users = [
    { id: 'a', status: 'Active', fullName: 'Account Name', employee: { firstName: 'Employee', lastName: 'Name', status: 'Active' } },
    { id: 'b', status: 'Active', fullName: 'Unlinked' },
    { id: 'c', status: 'Active', employee: { firstName: 'Former', status: 'Terminated' } },
    { id: 'd', status: 'Inactive', employee: { firstName: 'Inactive', status: 'Active' } },
  ];
  assert.deepEqual(getAssigneeOptions(users, null), [{ id: 'a', name: 'Employee Name' }]);
  assert.deepEqual(getAssigneeOptions(users, { _id: 'b', fullName: 'Unlinked' }), [
    { id: 'a', name: 'Employee Name' },
    { id: 'b', name: 'Unlinked (current assignee)', disabled: true },
  ]);
});
