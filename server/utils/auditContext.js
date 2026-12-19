const { AsyncLocalStorage } = require('async_hooks');

const requestContext = new AsyncLocalStorage();

function auditRequestContext(req, res, next) {
  requestContext.run(req, next);
}

function getClientIP(req) {
  const address = req.socket?.remoteAddress;
  if (!address) return 'Unknown';
  return address.startsWith('::ffff:') ? address.slice(7) : address;
}

function captureAuditContext(log) {
  const req = requestContext.getStore();
  if (!req) return;

  log.ipAddress = getClientIP(req);
  log.ipSource = req.socket?.remoteAddress ? 'direct' : 'unavailable';
  log.userAgent = req.get('user-agent') || '';
  const user = req.user || req.auditAuthenticatedUser;
  if (!user || log.action === 'Failed Login') {
    if (log.actor) {
      log.actor.identitySource = 'unverified';
      log.actor.photoCaptured = false;
      log.actor.profilePicture = undefined;
    }
    return;
  }

  const picture = user.profilePicture;
  const isSnapshot = !req.auditOmitPhoto && typeof picture === 'string' &&
    /^data:image\/(?:jpeg|png|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(picture) &&
    Buffer.byteLength(picture, 'utf8') <= 3 * 1024 * 1024;
  log.actor = {
    userId: String(user._id),
    userName: user.fullName || [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || 'Unknown',
    userEmail: user.email || '',
    initials: `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase(),
    role: user.role,
    department: user.department,
    jobTitle: user.jobTitle,
    identitySource: 'authenticated',
    photoCaptured: isSnapshot,
    profilePicture: isSnapshot ? picture : undefined,
  };
}

function hideAuditPhoto(doc, result) {
  if (result.actor) delete result.actor.profilePicture;
  return result;
}

module.exports = { auditRequestContext, getClientIP, captureAuditContext, hideAuditPhoto };
