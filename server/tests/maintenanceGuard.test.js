const test = require('node:test');
const assert = require('node:assert/strict');
const { createMaintenanceGuard } = require('../middleware/maintenanceGuard');
const { createMaintenanceState, isMaintenanceBypassRole } = require('../utils/maintenanceMode');

const stateWith = (enabled) => ({ isEnabled: async () => enabled });
const decodeToken = (token) => {
  if (token === 'bad') throw new Error('invalid');
  const [role, type = 'access'] = token.split(':');
  return { role, type };
};

const run = async (guard, { path = '/hr/employees', token, method = 'GET' } = {}) => {
  const req = { path, method, headers: {}, cookies: token ? { authToken: token } : {} };
  const result = { status: null, body: null, nextCalled: false };
  const res = {
    status(code) { result.status = code; return this; },
    json(body) { result.body = body; return this; },
  };
  await guard(req, res, () => { result.nextCalled = true; });
  return result;
};

test('blocks signed-in non-admin users while maintenance is on', async () => {
  const guard = createMaintenanceGuard({ state: stateWith(true), decode: decodeToken });
  const result = await run(guard, { token: 'Editor' });
  assert.equal(result.status, 503);
  assert.equal(result.body.maintenance, true);
  assert.equal(result.nextCalled, false);
});

test('lets Admin and Security Admin through during maintenance', async () => {
  const guard = createMaintenanceGuard({ state: stateWith(true), decode: decodeToken });
  assert.equal((await run(guard, { token: 'Admin' })).nextCalled, true);
  assert.equal((await run(guard, { token: 'Security Admin' })).nextCalled, true);
});

test('does not block anyone when maintenance is off', async () => {
  const guard = createMaintenanceGuard({ state: stateWith(false), decode: decodeToken });
  assert.equal((await run(guard, { token: 'Editor' })).nextCalled, true);
});

test('keeps sign-in, verify, logout, health and public settings reachable', async () => {
  const guard = createMaintenanceGuard({ state: stateWith(true), decode: decodeToken });
  for (const path of ['/auth/login', '/auth/mfa-verify', '/auth/verify', '/auth/logout', '/health', '/settings/public']) {
    assert.equal((await run(guard, { path, token: 'Editor' })).nextCalled, true, path);
  }
});

test('passes through requests without a valid access token', async () => {
  const guard = createMaintenanceGuard({ state: stateWith(true), decode: decodeToken });
  assert.equal((await run(guard)).nextCalled, true);
  assert.equal((await run(guard, { token: 'bad' })).nextCalled, true);
  assert.equal((await run(guard, { token: 'Editor:mfa-pending' })).nextCalled, true);
});

test('maintenance state caches the flag and reflects invalidate()', async () => {
  let current = false;
  let loads = 0;
  let clock = 0;
  const state = createMaintenanceState({
    loadFlag: async () => { loads += 1; return current; },
    ttlMs: 1000,
    now: () => clock,
  });

  assert.equal(await state.isEnabled(), false);
  current = true;
  assert.equal(await state.isEnabled(), false);
  assert.equal(loads, 1);

  clock = 1001;
  assert.equal(await state.isEnabled(), true);
  assert.equal(loads, 2);

  state.invalidate(false);
  assert.equal(await state.isEnabled(), false);
  assert.equal(loads, 2);
});

test('maintenance state keeps the last value when the lookup fails', async () => {
  let clock = 0;
  let fail = false;
  const state = createMaintenanceState({
    loadFlag: async () => { if (fail) throw new Error('db down'); return true; },
    ttlMs: 10,
    now: () => clock,
  });
  assert.equal(await state.isEnabled(), true);
  fail = true;
  clock = 50;
  assert.equal(await state.isEnabled(), true);
});

test('bypass roles are case-insensitive', () => {
  assert.equal(isMaintenanceBypassRole(' admin '), true);
  assert.equal(isMaintenanceBypassRole('Editor'), false);
  assert.equal(isMaintenanceBypassRole(undefined), false);
});
