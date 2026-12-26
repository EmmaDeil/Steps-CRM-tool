const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'test-secret-tasks-isolation';
process.env.JWT_REFRESH_SECRET = 'test-refresh-tasks-isolation';

const auth = require('../middleware/auth');
const Organization = require('../models/Organization');
const Project = require('../models/Project');
const Task = require('../models/Task');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Notification = require('../models/Notification');
const FileModel = require('../models/File');
const { setStorageAdapter } = require('../services/storage');

function makeQuery(result) {
  const q = {
    populate() { return q; },
    select() { return q; },
    sort() { return q; },
    skip() { return q; },
    limit() { return q; },
    lean: async () => (typeof result === 'function' ? result() : result),
    then: (resolve, reject) =>
      Promise.resolve(typeof result === 'function' ? result() : result).then(resolve, reject),
  };
  return q;
}

test('tasks, projects, and notifications enforce strict organizationId isolation and RBAC', async (t) => {
  const orgA = { _id: new mongoose.Types.ObjectId(), name: 'Org A', domain: 'org-a', plan: 'pro', isActive: true, settings: { allowInvites: true, defaultTaskStatus: 'todo', reminderLeadHours: 24 } };
  const orgB = { _id: new mongoose.Types.ObjectId(), name: 'Org B', domain: 'org-b', plan: 'free', isActive: true, settings: { allowInvites: true, defaultTaskStatus: 'todo', reminderLeadHours: 24 } };
  const defaultOrg = { _id: new mongoose.Types.ObjectId(), name: 'Main App', isDefault: true, isActive: true };

  const userA = { _id: new mongoose.Types.ObjectId(), firstName: 'Alice', lastName: 'Admin', fullName: 'Alice Admin', email: 'alice@orga.test', role: 'user', organizationId: orgA._id, organizationRole: 'admin', status: 'Active' };
  const memberA = { _id: new mongoose.Types.ObjectId(), firstName: 'Mike', lastName: 'Member', fullName: 'Mike Member', email: 'mike@orga.test', role: 'user', organizationId: orgA._id, organizationRole: 'member', status: 'Active' };
  const userB = { _id: new mongoose.Types.ObjectId(), firstName: 'Bob', lastName: 'Boss', fullName: 'Bob Boss', email: 'bob@orgb.test', role: 'user', organizationId: orgB._id, organizationRole: 'admin', status: 'Active' };
  const memberA2 = { _id: new mongoose.Types.ObjectId(), firstName: 'Nina', lastName: 'Member', email: 'nina@orga.test', role: 'user', organizationId: orgA._id, status: 'Active' };
  const defaultAdmin = { _id: new mongoose.Types.ObjectId(), firstName: 'Admin', lastName: 'Main', role: 'Admin', organizationId: defaultOrg._id, status: 'Active' };
  const legacyUser = { _id: new mongoose.Types.ObjectId(), firstName: 'Legacy', lastName: 'Employee', role: 'user', organizationId: null, status: 'Active' };
  const employeeA = { _id: new mongoose.Types.ObjectId(), firstName: 'Employee', lastName: 'Mike', status: 'Active', userRef: memberA._id };
  const employeeA2 = { _id: new mongoose.Types.ObjectId(), firstName: 'Employee', lastName: 'Nina', status: 'Active', userRef: null };
  const employeeB = { _id: new mongoose.Types.ObjectId(), firstName: 'Private', lastName: 'Employee', status: 'Active', userRef: userB._id };
  const legacyEmployee = { _id: new mongoose.Types.ObjectId(), firstName: 'Legacy', lastName: 'Employee', status: 'Active', userRef: legacyUser._id };
  memberA2.employeeRef = employeeA2._id;
  userA.employeeRef = employeeB._id;

  const usersById = new Map([
    [String(userA._id), userA],
    [String(memberA._id), memberA],
    [String(memberA2._id), memberA2],
    [String(userB._id), userB],
    [String(defaultAdmin._id), defaultAdmin],
    [String(legacyUser._id), legacyUser],
  ]);
  const orgsById = new Map([
    [String(orgA._id), orgA],
    [String(orgB._id), orgB],
    [String(defaultOrg._id), defaultOrg],
  ]);

  const projectB = {
    _id: new mongoose.Types.ObjectId(),
    organizationId: orgB._id,
    name: 'Org B Secret Project',
    description: 'Confidential',
    color: '#3b82f6',
    status: 'active',
    createdBy: userB._id,
    collaborators: [],
    save: async function save() { return this; },
    deleteOne: async function deleteOne() { return { deletedCount: 1 }; },
  };
  const projects = [projectB];

  const taskB = {
    _id: new mongoose.Types.ObjectId(),
    organizationId: orgB._id,
    title: 'Org B Private Task',
    status: 'todo',
    priority: 'high',
    createdBy: userB._id,
    assignee: userB._id,
    collaborators: [],
    comments: [],
    attachments: [],
    projectId: projectB._id,
    project: projectB.name,
    save: async function save() { return this; },
    deleteOne: async function deleteOne() { return { deletedCount: 1 }; },
  };
  const tasks = [taskB];

  const notifB = {
    _id: new mongoose.Types.ObjectId(),
    organizationId: orgB._id,
    targetUser: userB._id,
    title: 'Org B Alert',
    message: 'Secret alert',
    category: 'tasks',
    readBy: [],
    dismissedBy: [],
    save: async function save() { return this; },
    deleteOne: async function deleteOne() { return { deletedCount: 1 }; },
  };
  const fileB = {
    _id: new mongoose.Types.ObjectId(),
    organizationId: orgB._id,
    storageProvider: 'mock',
    storageKey: `${orgB._id}/attachment/secret.txt`,
    originalName: 'secret.txt',
    mimeType: 'text/plain',
    size: 6,
    fileType: 'attachment',
    uploadedBy: userB._id,
    deleteOne: async function deleteOne() { return { deletedCount: 1 }; },
  };
  setStorageAdapter({
    provider: 'mock',
    async getObject() { return Buffer.from('secret'); },
    async deleteObject() {},
    async healthCheck() { return { ok: true, provider: 'mock' }; },
  });
  t.after(() => setStorageAdapter(null));

  t.mock.method(auth, 'authMiddleware', (req, res, next) => {
    const id = req.get('x-test-user-id');
    const found = usersById.get(id);
    if (!found) return res.status(401).json({ success: false, error: 'Unauthorized' });
    req.user = { ...found };
    next();
  });

  t.mock.method(Organization, 'findById', (id) => orgsById.get(String(id)) || null);
  const matchesUserScope = (user, filter) => {
    const orgFilter = filter.organizationId;
    const allowed = orgFilter?.$in || [orgFilter];
    return allowed.some((id) =>
      id == null ? user.organizationId == null : String(user.organizationId) === String(id),
    );
  };
  t.mock.method(User, 'findOne', (filter) => {
    const match = [...usersById.values()].find(
      (u) => (!filter._id || String(u._id) === String(filter._id)) &&
        (!filter.organizationId || matchesUserScope(u, filter)),
    );
    return makeQuery(match || null);
  });
  t.mock.method(User, 'findById', (id) => {
    const u = usersById.get(String(id));
    return u ? { ...u, save: async function save() { usersById.set(String(this._id), this); return this; }, select: () => makeQuery(u) } : null;
  });
  t.mock.method(User, 'find', (filter) =>
    makeQuery([...usersById.values()].filter((u) => matchesUserScope(u, filter))),
  );
  t.mock.method(Employee, 'find', (filter) => {
    const userIds = filter.$or[0].userRef.$in.map(String);
    const employeeIds = filter.$or[1]._id.$in.map(String);
    return makeQuery([employeeA, employeeA2, employeeB, legacyEmployee].filter((employee) =>
      userIds.includes(String(employee.userRef)) || employeeIds.includes(String(employee._id)),
    ));
  });

  t.mock.method(Project, 'find', (filter) =>
    makeQuery(projects.filter((p) => String(p.organizationId) === String(filter.organizationId))),
  );
  t.mock.method(Project, 'findById', (id) =>
    makeQuery(projects.find((p) => String(p._id) === String(id)) || null),
  );
  t.mock.method(Project, 'create', async (doc) => {
    const created = { ...doc, _id: new mongoose.Types.ObjectId(), collaborators: [] };
    projects.push(created);
    return created;
  });

  t.mock.method(Task, 'find', (filter) =>
    makeQuery(tasks.filter((item) => String(item.organizationId) === String(filter.organizationId))),
  );
  t.mock.method(Task, 'findById', (id) =>
    makeQuery(tasks.find((item) => String(item._id) === String(id)) || null),
  );
  t.mock.method(Task, 'create', async (doc) => {
    const created = {
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      collaborators: [],
      comments: [],
      attachments: [],
    };
    tasks.push(created);
    return created;
  });
  t.mock.method(Task, 'countDocuments', async (filter) =>
    tasks.filter((item) => String(item.organizationId) === String(filter.organizationId)).length,
  );
  t.mock.method(Task, 'aggregate', async () => []);

  t.mock.method(Notification, 'find', (filter) => {
    const orgClause = filter.$and?.find((c) => c.$or)?.$or || [];
    const targetOrg = orgClause[0]?.organizationId || filter.$and?.find((c) => c.organizationId)?.organizationId;
    return makeQuery(String(targetOrg) === String(orgB._id) ? [notifB] : []);
  });
  t.mock.method(Notification, 'countDocuments', async (filter) => {
    const orgClause = filter.$and?.find((c) => c.$or)?.$or || [];
    const targetOrg = orgClause[0]?.organizationId || filter.$and?.find((c) => c.organizationId)?.organizationId;
    return String(targetOrg) === String(orgB._id) ? 1 : 0;
  });
  t.mock.method(Notification, 'findById', async (id) => (String(id) === String(notifB._id) ? notifB : null));
  const createdNotifications = [];
  t.mock.method(Notification, 'create', async (doc) => {
    createdNotifications.push(doc);
    return doc;
  });
  t.mock.method(FileModel, 'find', (filter) =>
    makeQuery(String(filter.organizationId) === String(orgB._id) ? [fileB] : []),
  );
  t.mock.method(FileModel, 'findById', (id) =>
    makeQuery(String(id) === String(fileB._id) ? fileB : null),
  );

  const app = express();
  app.use(express.json());
  app.use('/api/organizations', require('../routes/organizations.routes'));
  app.use('/api/projects', require('../routes/projects.routes'));
  app.use('/api/tasks', require('../routes/tasks.routes'));
  app.use('/api/workspace-users', require('../routes/workspaceUsers.routes'));
  app.use('/api/notifications', require('../routes/workspaceNotifications.routes'));
  app.use('/api/files', require('../routes/files.routes'));

  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const base = `http://127.0.0.1:${server.address().port}`;
  const req = (method, path, userId, body) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(userId ? { 'x-test-user-id': String(userId) } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  // 1. Unauthenticated requests rejected
  assert.equal((await req('GET', '/api/tasks')).status, 401);

  // 2. Org A cannot list or fetch Org B's tasks
  const listA = await (await req('GET', '/api/tasks', userA._id)).json();
  assert.equal(listA.success, true);
  assert.equal(listA.data.length, 0);
  assert.equal((await req('GET', `/api/tasks/${taskB._id}`, userA._id)).status, 404);
  assert.equal((await req('PATCH', `/api/tasks/${taskB._id}/status`, userA._id, { status: 'done' })).status, 404);
  assert.equal((await req('DELETE', `/api/tasks/${taskB._id}`, userA._id)).status, 404);
  assert.equal((await req('POST', `/api/tasks/${taskB._id}/comments`, userA._id, { text: 'Sneak' })).status, 404);

  // 3. Org A cannot forge organizationId in query or body
  assert.equal((await req('GET', `/api/tasks?organizationId=${orgB._id}`, userA._id)).status, 403);
  assert.equal((await req('POST', '/api/tasks', userA._id, { title: 'Forged', organizationId: String(orgB._id) })).status, 403);

  // 4. Org A cannot assign Org B user or link Org B project
  assert.equal((await req('POST', '/api/tasks', userA._id, { title: 'Cross', assignee: String(userB._id) })).status, 404);
  assert.equal((await req('POST', '/api/tasks', userA._id, { title: 'Cross', projectId: String(projectB._id) })).status, 404);

  // 5. Org A cannot access Org B's projects, org details, users, or notifications
  const projListA = await (await req('GET', '/api/projects', userA._id)).json();
  assert.equal(projListA.data.length, 0);
  assert.equal((await req('GET', `/api/projects/${projectB._id}`, userA._id)).status, 404);
  assert.equal((await req('GET', `/api/organizations/${orgB._id}`, userA._id)).status, 403);
  assert.equal((await req('GET', `/api/organizations/${orgB._id}/users`, userA._id)).status, 403);
  assert.equal((await req('GET', `/api/workspace-users/${userB._id}`, userA._id)).status, 404);
  const workspaceUsersA = (await (await req('GET', '/api/workspace-users', userA._id)).json()).data;
  assert.equal(workspaceUsersA.find((u) => u.id === String(memberA._id)).employee.firstName, 'Employee');
  assert.equal(workspaceUsersA.find((u) => u.id === String(memberA2._id)).employee.lastName, 'Nina');
  assert.equal(workspaceUsersA.find((u) => u.id === String(userA._id)).employee, null);
  assert.equal(workspaceUsersA.some((u) => u.id === String(userB._id)), false);
  assert.equal(workspaceUsersA.some((u) => u.id === String(legacyUser._id)), false);
  assert.equal((await req('PUT', `/api/notifications/${notifB._id}/read`, userA._id)).status, 404);
  assert.equal((await req('PUT', `/api/notifications/${notifB._id}/action`, userA._id, { action: 'complete' })).status, 404);
  const filesA = await (await req('GET', '/api/files', userA._id)).json();
  assert.equal(filesA.data.length, 0);
  assert.equal((await req('GET', `/api/files/${fileB._id}`, userA._id)).status, 404);
  assert.equal((await req('GET', `/api/files/metadata/${fileB._id}`, userA._id)).status, 404);
  assert.equal((await req('DELETE', `/api/files/${fileB._id}`, userA._id)).status, 404);

  // 6. RBAC: member in Org A cannot create projects or escalate own role
  assert.equal((await req('POST', '/api/projects', memberA._id, { name: 'Forbidden Project' })).status, 403);
  assert.equal((await req('PUT', `/api/workspace-users/${memberA._id}`, memberA._id, { role: 'admin' })).status, 403);
  assert.equal((await req('PUT', '/api/organizations/current', memberA._id, { name: 'Hijacked' })).status, 403);

  // 7. Org B owner can access their own task
  const taskBRes = await req('GET', `/api/tasks/${taskB._id}`, userB._id);
  assert.equal(taskBRes.status, 200);
  assert.equal((await taskBRes.json()).data.title, 'Org B Private Task');

  // Default app accounts can be assigned before their first Tasks visit.
  const defaultUsers = (await (await req('GET', '/api/workspace-users', defaultAdmin._id)).json()).data;
  assert.equal(defaultUsers.find((u) => u.id === String(legacyUser._id)).employee.firstName, 'Legacy');
  assert.equal(defaultUsers.some((u) => u.id === String(userB._id)), false);
  assert.equal((await req('POST', '/api/tasks', defaultAdmin._id, {
    title: 'Assign legacy employee', assignee: String(legacyUser._id),
  })).status, 201);
  assert.equal(String(tasks[tasks.length - 1].assignee), String(legacyUser._id));
  assert.equal(String(createdNotifications[0].targetUser), String(legacyUser._id));
  assert.equal(legacyUser.organizationId, null);
  assert.equal((await req('POST', '/api/tasks', userA._id, {
    title: 'Cannot assign legacy employee', assignee: String(legacyUser._id),
  })).status, 404);
  assert.equal((await req('POST', '/api/tasks', defaultAdmin._id, {
    title: 'Cannot assign other organization', assignee: String(userB._id),
  })).status, 404);
});
