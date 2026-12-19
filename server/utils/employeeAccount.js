const Employee = require('../models/Employee');
const User = require('../models/User');

function normalizeWorkArrangement(value) {
  return value === 'Onsite' ? 'On-site' : value;
}

function linkError(message) {
  const error = new Error(message);
  error.status = 409;
  return error;
}

async function linkedAccount(employee, session) {
  const refs = [{ employeeRef: employee._id }];
  if (employee.userRef) refs.push({ _id: employee.userRef });
  let users = await User.find({ $or: refs }).limit(2).session(session).lean();
  if (users.length > 1 || (employee.userRef && !users.some(user => String(user._id) === String(employee.userRef)))) {
    throw linkError('Employee account links conflict. Contact an administrator.');
  }
  if (!users.length && employee.email) {
    const email = employee.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchingUsers = await User.find({ email: { $regex: `^${email}$`, $options: 'i' } }).limit(2).session(session).lean();
    const matchingEmployees = await Employee.find({ email: { $regex: `^${email}$`, $options: 'i' } }).limit(2).session(session).lean();
    if (matchingUsers.length && (matchingUsers.length !== 1 || matchingEmployees.length !== 1 ||
        String(matchingEmployees[0]._id) !== String(employee._id) || matchingUsers[0].employeeRef)) {
      throw linkError('Employee email matches an ambiguous or already linked account.');
    }
    users = matchingUsers;
  }
  const user = users[0];
  if (user?.employeeRef && String(user.employeeRef) !== String(employee._id)) {
    throw linkError('Employee account links conflict. Contact an administrator.');
  }
  return user || null;
}

async function updateEmployeeAndAccount(employee, updateData, session) {
  const user = await linkedAccount(employee, session);
  if (updateData.email) {
    const email = updateData.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = await Employee.find({ email: { $regex: `^${email}$`, $options: 'i' } }).limit(2).session(session).lean();
    if (matches.some(item => String(item._id) !== String(employee._id))) {
      throw linkError('Another employee already uses that email.');
    }
  }
  const employeeUpdate = { ...updateData };
  if (user && !employee.userRef) employeeUpdate.userRef = user._id;
  const updated = await Employee.findByIdAndUpdate(employee._id, employeeUpdate, {
    new: true, runValidators: true, session,
  }).select('-__v').lean();
  if (!updated) throw linkError('Employee no longer exists.');
  if (user) {
    const accountUpdate = {};
    if (!user.employeeRef) accountUpdate.employeeRef = employee._id;
    for (const [employeeField, userField] of Object.entries({
      firstName: 'firstName', lastName: 'lastName', email: 'email',
      phone: 'phoneNumber', department: 'department', jobTitle: 'jobTitle', avatar: 'profilePicture',
    })) {
      if (employeeField === 'avatar') {
        if (Object.prototype.hasOwnProperty.call(updateData, 'avatar')) accountUpdate[userField] = updated.avatar;
      } else if (updated[employeeField] !== undefined) {
        accountUpdate[userField] = updated[employeeField];
      }
    }
    if (Object.prototype.hasOwnProperty.call(accountUpdate, 'firstName') || Object.prototype.hasOwnProperty.call(accountUpdate, 'lastName')) {
      accountUpdate.fullName = [updated.firstName, updated.lastName].filter(Boolean).join(' ');
    }
    const changedEmail = accountUpdate.email && accountUpdate.email.toLowerCase() !== user.email?.toLowerCase();
    if (changedEmail) accountUpdate.isEmailVerified = false;
    if (Object.keys(accountUpdate).length) {
      const update = { $set: accountUpdate };
      if (changedEmail) update.$unset = { emailVerificationToken: 1, emailVerificationExpires: 1 };
      const savedUser = await User.findByIdAndUpdate(user._id, update, { session, runValidators: true });
      if (!savedUser) throw linkError('The linked account no longer exists.');
    }
  }
  return updated;
}

async function resolveEmployeeForUser(user) {
  const refs = [{ userRef: user._id }];
  if (user.employeeRef) refs.push({ _id: user.employeeRef });
  const employees = await Employee.find({ $or: refs }).limit(2).lean();
  if ((user.employeeRef && !employees.length) || employees.length > 1 || (employees[0]?.userRef && String(employees[0].userRef) !== String(user._id)) ||
      (employees[0] && user.employeeRef && String(employees[0]._id) !== String(user.employeeRef))) {
    throw linkError('Your employee account links conflict. Contact an administrator.');
  }
  return employees[0] || null;
}

module.exports = { linkedAccount, updateEmployeeAndAccount, resolveEmployeeForUser, normalizeWorkArrangement };
