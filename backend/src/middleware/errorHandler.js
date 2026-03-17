'use strict';

const { logger } = require('./logger');
const { HTTP_STATUS } = require('../utils/constants');

/**
 * Converts known error types to appropriate HTTP responses and logs them.
 *
 * @param {Error} err
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next  - Required by Express signature (4-arg middleware)
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Determine status code ─────────────────────────────────────────────────────
  let statusCode = err.statusCode || err.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;

  // express-validator / validation errors
  if (err.name === 'ValidationError') statusCode = HTTP_STATUS.BAD_REQUEST;

  // JWT / auth errors
  if (err.name === 'UnauthorizedError') statusCode = HTTP_STATUS.UNAUTHORIZED;

  // Log with appropriate severity
  if (statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    logger.error('Unhandled server error', {
      message: err.message,
      stack: err.stack,
      method: req.method,
      url: req.originalUrl,
      ip: req.ip,
    });
  } else {
    logger.warn('Client error', {
      message: err.message,
      statusCode,
      method: req.method,
      url: req.originalUrl,
    });
  }

  // Build response payload
  const payload = {
    error: {
      message: err.message || 'An unexpected error occurred',
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    },
  };

  res.status(statusCode).json(payload);
}

/**
 * Catches requests that matched no route and forwards a 404 error.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function notFoundHandler(req, res, next) {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.statusCode = HTTP_STATUS.NOT_FOUND;
  next(err);
}

module.exports = { errorHandler, notFoundHandler };
