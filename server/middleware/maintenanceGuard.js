const jwt = require('jsonwebtoken');
const {
  getMaintenanceState,
  isMaintenanceBypassRole,
  maintenanceResponseBody,
} = require('../utils/maintenanceMode');

// Paths (relative to the /api mount) that must keep working during maintenance so
// users can sign in, see the maintenance notice and sign out.
const EXEMPT_PATHS = new Set([
  '/health',
  '/settings/public',
  '/auth/login',
  '/auth/mfa-verify',
  '/auth/verify',
  '/auth/logout',
]);

const readToken = (req) => {
  const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  return req.cookies?.authToken || bearer || null;
};

const defaultDecode = (token) => jwt.verify(token, process.env.JWT_SECRET);

// Blocks API requests from signed-in, non-admin users while maintenance mode is on.
// Requests without a valid session token pass through untouched so public pages and
// route-level authentication keep their existing behaviour.
const createMaintenanceGuard = ({
  state = getMaintenanceState(),
  decode = defaultDecode,
} = {}) => async (req, res, next) => {
  if (req.method === 'OPTIONS' || EXEMPT_PATHS.has(req.path)) return next();

  const token = readToken(req);
  if (!token) return next();

  let decoded;
  try {
    decoded = decode(token);
  } catch {
    return next();
  }
  if (!decoded || decoded.type !== 'access' || isMaintenanceBypassRole(decoded.role)) return next();

  if (!(await state.isEnabled())) return next();
  return res.status(503).json(maintenanceResponseBody());
};

module.exports = { createMaintenanceGuard, EXEMPT_PATHS };
