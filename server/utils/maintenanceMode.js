// Cached lookup of the organisation-wide maintenance flag.
// The flag is read on every API request, so it is cached briefly. Saving the
// setting calls invalidate() so the change applies immediately on this instance.

const MAINTENANCE_BYPASS_ROLES = ['admin', 'security admin'];
const MAINTENANCE_MESSAGE = 'The system is currently undergoing scheduled maintenance. Please try again later.';

const isMaintenanceBypassRole = (role) =>
  MAINTENANCE_BYPASS_ROLES.includes(String(role || '').trim().toLowerCase());

const createMaintenanceState = ({ loadFlag, ttlMs = 5000, now = Date.now } = {}) => {
  let cached = false;
  let expiresAt = 0;
  let pending = null;

  const isEnabled = async () => {
    if (now() < expiresAt) return cached;
    if (!pending) {
      pending = Promise.resolve()
        .then(loadFlag)
        .then((value) => {
          cached = value === true;
          expiresAt = now() + ttlMs;
        })
        // A database hiccup must never lock everyone out: keep the last known value.
        .catch((error) => {
          console.error('Maintenance flag lookup failed:', error.message);
          expiresAt = now() + ttlMs;
        })
        .finally(() => {
          pending = null;
        });
    }
    await pending;
    return cached;
  };

  const invalidate = (value) => {
    if (typeof value === 'boolean') {
      cached = value;
      expiresAt = now() + ttlMs;
    } else {
      expiresAt = 0;
    }
  };

  return { isEnabled, invalidate };
};

let sharedState = null;
const getMaintenanceState = () => {
  if (!sharedState) {
    sharedState = createMaintenanceState({
      loadFlag: async () => {
        const SystemSettings = require('../models/SystemSettings');
        const settings = await SystemSettings.findOne().select('maintenanceMode').lean();
        return settings?.maintenanceMode === true;
      },
    });
  }
  return sharedState;
};

const maintenanceResponseBody = () => ({
  success: false,
  maintenance: true,
  error: MAINTENANCE_MESSAGE,
  message: MAINTENANCE_MESSAGE,
});

module.exports = {
  MAINTENANCE_MESSAGE,
  isMaintenanceBypassRole,
  createMaintenanceState,
  getMaintenanceState,
  maintenanceResponseBody,
};
