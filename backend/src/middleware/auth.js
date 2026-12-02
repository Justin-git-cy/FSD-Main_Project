const jwt = require('jsonwebtoken');
const config = require('../config');
const { User } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const COOKIE_NAME = 'vp_token';

const signToken = (userId) =>
  jwt.sign({ id: userId }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

const setAuthCookie = (res, token) => {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: config.crossSiteCookies ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

const clearAuthCookie = (res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: config.crossSiteCookies ? 'none' : 'lax',
  });
};

const isAllowedOrigin = (rawHeader) => {
  if (!rawHeader) return true;
  let origin;
  try {
    origin = new URL(rawHeader).origin;
  } catch {
    return false;
  }
  if (config.clientUrls.includes(origin)) return true;
  if (config.nodeEnv !== 'production') {
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  }
  return false;
};

/**
 * Guards cookie-authenticated state-changing endpoints against cross-site request forgery
 * by validating Origin / Referer headers when supplied by browsers.
 */
const csrfOriginCheck = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin && !isAllowedOrigin(origin)) {
    return next(new ApiError(403, 'Cross-site request blocked by CSRF origin policy.'));
  }
  if (!origin && referer && !isAllowedOrigin(referer)) {
    return next(new ApiError(403, 'Cross-site request blocked by CSRF referer policy.'));
  }
  return next();
};

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  return null;
};

/**
 * Requires a valid JWT. Attaches the authenticated User document to req.user.
 */
const protect = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new ApiError(401, 'Authentication required. Please sign in to continue.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret);
  } catch (err) {
    throw new ApiError(401, 'Session expired or invalid. Please sign in again.');
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw new ApiError(401, 'The account associated with this session no longer exists.');
  }

  req.user = user;
  next();
});

/**
 * Attaches req.user if a valid JWT is present, otherwise continues as guest.
 */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(decoded.id);
    if (user) req.user = user;
  } catch (_) {
    // Ignore invalid/expired token for optional auth routes
  }
  next();
});

/**
 * Restricts access to users with one of the specified roles.
 */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }
  if (!roles.includes(req.user.role)) {
    return next(
      new ApiError(403, `Access denied. Requires one of the following roles: ${roles.join(', ')}.`)
    );
  }
  return next();
};

module.exports = {
  COOKIE_NAME,
  signToken,
  setAuthCookie,
  clearAuthCookie,
  csrfOriginCheck,
  protect,
  optionalAuth,
  requireRole,
};
