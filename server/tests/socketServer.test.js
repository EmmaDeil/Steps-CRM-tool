const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Server } = require('socket.io');
const { io: connect } = require('socket.io-client');

process.env.JWT_SECRET = 'socket-test-secret';
process.env.JWT_REFRESH_SECRET = 'socket-test-refresh-secret';
const { generateToken } = require('../middleware/auth');
const User = require('../models/User');
const Role = require('../models/Role');
const Organization = require('../models/Organization');
const { configureSocketServer } = require('../services/socketServer');

test('socket authentication and security subscriptions enforce access and organization', async t => {
  const users = {
    admin: { _id: 'admin', role: 'Admin', status: 'Active', organizationId: 'default' },
    member: { _id: 'member', role: 'user', status: 'Active', organizationId: 'default' },
    other: { _id: 'other', role: 'Admin', status: 'Active', organizationId: 'other' },
  };
  t.mock.method(User, 'findById', id => ({
    select: async () => users[id],
    then: (resolve, reject) => Promise.resolve(users[id]).then(resolve, reject),
  }));
  t.mock.method(Role, 'findOne', async () => null);
  t.mock.method(Organization, 'findById', async id => ({ _id: id, isDefault: id === 'default', isActive: true }));

  const server = http.createServer();
  const io = new Server(server);
  configureSocketServer(io, ['https://app.example.test']);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => io.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];
  t.after(() => sockets.forEach(socket => socket.disconnect()));
  const client = (name, origin = 'https://app.example.test') => {
    const cookie = name ? `authToken=${generateToken(name, users[name].role)}` : '';
    const socket = connect(url, { transports: ['websocket'], reconnection: false, extraHeaders: { Cookie: cookie, Origin: origin } });
    sockets.push(socket);
    return socket;
  };
  const outcome = socket => new Promise(resolve => {
    socket.once('connect', () => resolve('connected'));
    socket.once('connect_error', () => resolve('denied'));
  });
  assert.equal(await outcome(client(null)), 'denied');
  assert.equal(await outcome(client('admin', 'https://other.example.test')), 'denied');

  const admin = client('admin');
  const member = client('member');
  const other = client('other');
  assert.deepEqual(await Promise.all([outcome(admin), outcome(member), outcome(other)]), ['connected', 'connected', 'connected']);
  const denied = socket => new Promise(resolve => {
    socket.once('subscription-error', resolve);
    socket.emit('subscribe-security-logs');
  });
  await Promise.all([denied(member), denied(other)]);
  admin.emit('subscribe-security-logs');
  await new Promise(resolve => setTimeout(resolve, 50));
  const received = new Promise(resolve => admin.once('new-audit-log', resolve));
  io.to('security-logs').emit('new-audit-log', { action: 'test' });
  assert.deepEqual(await received, { action: 'test' });
  assert.equal(io.sockets.adapter.rooms.get('security-logs').size, 1);
  assert.equal(io.sockets.adapter.rooms.get('legacy-workflow').size, 2);
});
