const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

/**
 * Recursively removes MongoDB operator / prototype-pollution keys (`$...`, keys with `.`,
 * `__proto__`, `constructor`, `prototype`) from request payloads.
 */
const sanitizeValue = (val) => {
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val && typeof val === 'object') {
    const clean = {};
    for (const [key, entry] of Object.entries(val)) {
      if (
        key.startsWith('$') ||
        key.includes('.') ||
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype'
      ) {
        continue;
      }
      clean[key] = sanitizeValue(entry);
    }
    return clean;
  }
  return val;
};

/**
 * Express middleware factory validating req.body, req.query, and req.params with Zod.
 */
const validate = (schemas = {}) => (req, _res, next) => {
  try {
    if (schemas.params) {
      req.params = schemas.params.parse(sanitizeValue(req.params));
    }
    if (schemas.query) {
      req.query = schemas.query.parse(sanitizeValue(req.query));
    }
    if (schemas.body) {
      req.body = schemas.body.parse(sanitizeValue(req.body));
    }
    return next();
  } catch (err) {
    if (err instanceof ZodError) {
      const message = err.errors
        .map((issue) => {
          const path = issue.path.length ? `${issue.path.join('.')}: ` : '';
          return `${path}${issue.message}`;
        })
        .join('; ');
      return next(new ApiError(400, message || 'Invalid request payload'));
    }
    return next(err);
  }
};

module.exports = { validate, sanitizeValue };
