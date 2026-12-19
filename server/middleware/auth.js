const jwt = require('jsonwebtoken');
const UserModel = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!JWT_SECRET || !JWT_REFRESH_SECRET) {
  throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be set in environment variables');
}

// Enhanced token generation with additional claims
const generateToken = (userId, userRole, expiresIn = '7d') => {
  return jwt.sign(
    { 
      userId,
      role: userRole,
      type: 'access',
      iat: Math.floor(Date.now() / 1000),
    },
    JWT_SECRET,
    { expiresIn }
  );
};

// Generate a short-lived MFA-pending token (not a full access token)
const generateMfaPendingToken = (userId) => {
  return jwt.sign(
    {
      userId,
      type: 'mfa-pending',
      iat: Math.floor(Date.now() / 1000),
    },
    JWT_SECRET,
    { expiresIn: '5m' }
  );
};

// Verify an MFA-pending token
const verifyMfaPendingToken = (token) => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.type !== 'mfa-pending') {
      return { valid: false, error: 'Invalid token type' };
    }
    return { valid: true, userId: decoded.userId };
  } catch (error) {
    return { valid: false, error: error.message };
  }
};

// Generate refresh token (longer expiry)
const generateRefreshToken = (userId) => {
  return jwt.sign(
    { 
      userId,
      type: 'refresh',
      iat: Math.floor(Date.now() / 1000),
    },
    JWT_REFRESH_SECRET,
    { expiresIn: '30d' }
  );
};

// Middleware to verify JWT token
const authMiddleware = async (req, res, next) => {
  try {
    const bearerToken = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const token = req.cookies?.authToken || bearerToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No authentication token provided',
      });
    }

    // Verify token
    const decoded = jwt.verify(token, JWT_SECRET);

    // Verify token type
    if (decoded.type !== 'access') {
      return res.status(401).json({
        success: false,
        error: 'Invalid token type',
      });
    }

    // Get user from database
    const user = await UserModel.findById(decoded.userId).select('-password');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found',
      });
    }

    if (user.status !== 'Active') {
      return res.status(403).json({
        success: false,
        error: 'Account is not active',
      });
    }

    // Verify role matches token
    if (decoded.role && user.role !== decoded.role) {
      return res.status(401).json({
        success: false,
        error: 'Token role mismatch',
      });
    }

    // Attach user to request
    req.user = user;
    req.tokenPayload = decoded;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        error: 'Invalid token',
      });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: 'Token expired',
        expired: true, // Flag for frontend to handle
      });
    }
    return res.status(500).json({
      success: false,
      error: 'Authentication failed',
    });
  }
};

// Middleware to check if user has required role
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
      });
    }

    next();
  };
};

// Verify refresh token
const verifyRefreshToken = (token) => {
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET);
    if (decoded.type !== 'refresh') {
      throw new Error('Invalid token type');
    }
    return { valid: true, userId: decoded.userId };
  } catch (error) {
    return { valid: false, error: error.message };
  }
};

module.exports = {
  authMiddleware,
  verifyToken: authMiddleware, // Alias for compatibility
  requireRole,
  generateToken,
  generateMfaPendingToken,
  verifyMfaPendingToken,
  generateRefreshToken,
  verifyRefreshToken,
  JWT_SECRET,
  JWT_REFRESH_SECRET,
};
