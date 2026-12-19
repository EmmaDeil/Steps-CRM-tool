const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { updateEmployeeAndAccount, resolveEmployeeForUser, normalizeWorkArrangement } = require('../utils/employeeAccount');

function query(value) {
  return {
    limit() { return this; },
    session() { return this; },
    select() { return this; },
    lean: async () => value,
  };
}

test('legacy Onsite work arrangements normalize to the employee schema value', async () => {
  const arrangement = normalizeWorkArrangement('Onsite');
  assert.equal(arrangement, 'On-site');
  await Employee.validate({ workArrangement: arrangement }, ['workArrangement']);
  assert.equal(normalizeWorkArrangement('Hybrid'), 'Hybrid');
  await assert.rejects(() => Employee.validate({ workArrangement: 'invalid' }, ['workArrangement']));
});

test('employee changes update the linked account without changing access roles', async (t) => {
  const employee = { _id: new mongoose.Types.ObjectId(), firstName: 'Ada', lastName: 'Old', email: 'old@example.test', userRef: new mongoose.Types.ObjectId() };
  const user = { _id: employee.userRef, employeeRef: employee._id, email: employee.email, role: 'Admin', status: 'Active', isEmailVerified: true };
  const session = {};
  const changes = { lastName: 'New', email: 'new@example.test', department: 'Finance', phone: '123', avatar: 'data:image/png;base64,abc=', role: 'Manager', status: 'On Leave' };
  let savedAccount;
  t.mock.method(User, 'find', () => query([user]));
  t.mock.method(Employee, 'find', () => query([]));
  t.mock.method(Employee, 'findByIdAndUpdate', (id, update, options) => {
    assert.equal(String(id), String(employee._id));
    assert.equal(options.session, session);
    return query({ ...employee, ...update });
  });
  t.mock.method(User, 'findByIdAndUpdate', async (id, update, options) => {
    assert.equal(String(id), String(user._id));
    assert.equal(options.session, session);
    savedAccount = update;
    return user;
  });
  const result = await updateEmployeeAndAccount(employee, changes, session);
  assert.equal(result.email, changes.email);
  assert.equal(savedAccount.$set.fullName, 'Ada New');
  assert.equal(savedAccount.$set.email, changes.email);
  assert.equal(savedAccount.$set.phoneNumber, '123');
  assert.equal(savedAccount.$set.profilePicture, changes.avatar);
  assert.equal(savedAccount.$set.isEmailVerified, false);
  assert.equal(savedAccount.$unset.emailVerificationToken, 1);
  assert.equal(savedAccount.$set.role, undefined);
  assert.equal(savedAccount.$set.status, undefined);
});

test('a unique unlinked account is linked in both directions, but ambiguous links are rejected', async (t) => {
  const employee = { _id: new mongoose.Types.ObjectId(), firstName: 'Ada', lastName: 'Test', email: 'ada@example.test' };
  const user = { _id: new mongoose.Types.ObjectId(), email: employee.email };
  let matchingEmployees = [employee];
  let employeeUpdate;
  let userUpdate;
  t.mock.method(User, 'find', filter => query(filter.$or ? [] : [user]));
  t.mock.method(Employee, 'find', () => query(matchingEmployees));
  t.mock.method(Employee, 'findByIdAndUpdate', (id, update) => { employeeUpdate = update; return query({ ...employee, ...update }); });
  t.mock.method(User, 'findByIdAndUpdate', async (id, update) => { userUpdate = update; return user; });
  await updateEmployeeAndAccount(employee, { department: 'Operations' }, {});
  assert.equal(String(employeeUpdate.userRef), String(user._id));
  assert.equal(String(userUpdate.$set.employeeRef), String(employee._id));
  matchingEmployees = [employee, { _id: new mongoose.Types.ObjectId() }];
  await assert.rejects(() => updateEmployeeAndAccount(employee, {}, {}), /ambiguous/);
});

test('payroll resolves either consistent reference but rejects conflicting references', async (t) => {
  const user = { _id: new mongoose.Types.ObjectId(), employeeRef: new mongoose.Types.ObjectId() };
  let employees = [{ _id: user.employeeRef }];
  t.mock.method(Employee, 'find', () => query(employees));
  assert.equal(String((await resolveEmployeeForUser(user))._id), String(user.employeeRef));
  employees = [{ _id: user.employeeRef, userRef: new mongoose.Types.ObjectId() }];
  await assert.rejects(() => resolveEmployeeForUser(user), /conflict/);
  employees = [];
  await assert.rejects(() => resolveEmployeeForUser(user), /conflict/);
});
