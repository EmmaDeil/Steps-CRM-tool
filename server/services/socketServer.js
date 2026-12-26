const cookieParser = require('cookie-parser');
const { authMiddleware } = require('../middleware/auth');
const { checkSecurityPermission } = require('../middleware/securityAuth');
const { ensureUserOrganization } = require('../middleware/tenantScope');
const { hasModuleAction } = require('../utils/moduleAccess');

function runMiddleware(middleware, req) {
  return new Promise((resolve, reject) => {
    const res = {
      status() { return this; },
      json(body) { reject(new Error(body.error || 'Access denied')); },
    };
    Promise.resolve(middleware(req, res, resolve)).catch(reject);
  });
}

function configureSocketServer(io, allowedOrigins) {
  const parseCookies = cookieParser();
  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      if (origin && !allowedOrigins.includes(origin)) throw new Error('Origin not allowed');
      await new Promise((resolve, reject) => {
        parseCookies(socket.request, {}, error => error ? reject(error) : resolve());
      });
      await runMiddleware(authMiddleware, socket.request);
      const organization = await ensureUserOrganization(socket.request.user);
      if (!organization || organization.isActive === false) throw new Error('Organization unavailable');
      socket.data.isDefaultOrganization = organization.isDefault === true;
      const expiresAt = socket.request.tokenPayload.exp * 1000;
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error('Session expired');
      socket.data.expiryTimer = setTimeout(() => socket.disconnect(true), Math.min(expiresAt - Date.now(), 2147483647));
      next();
    } catch (error) {
      console.error('Socket authentication failed:', error.message);
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', socket => {
    if (socket.data.isDefaultOrganization && hasModuleAction(socket.request.user, 'Material Requests', 'view')) {
      socket.join('legacy-workflow');
    }
    socket.on('subscribe-security-logs', async () => {
      try {
        if (!socket.data.isDefaultOrganization) throw new Error('Security logs unavailable');
        await runMiddleware(authMiddleware, socket.request);
        await runMiddleware(checkSecurityPermission('viewLogs'), socket.request);
        await socket.join('security-logs');
      } catch (error) {
        console.error('Socket security subscription denied:', error.message);
        socket.emit('subscription-error', { message: 'Security log access denied' });
      }
    });
    socket.on('unsubscribe-security-logs', () => socket.leave('security-logs'));
    socket.on('disconnect', () => clearTimeout(socket.data.expiryTimer));
  });
}

module.exports = { configureSocketServer };
