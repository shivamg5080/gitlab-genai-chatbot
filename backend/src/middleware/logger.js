'use strict';

const winston = require('winston');
const config = require('../utils/config');

// ── Winston logger ────────────────────────────────────────────────────────────

const { combine, timestamp, printf, colorize, errors } = winston.format;

const logFormat = printf(({ level, message, timestamp: ts, stack, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `${ts} [${level}]: ${stack || message}${metaStr}`;
});

const transports = [
  new winston.transports.Console({
    format: combine(colorize(), timestamp(), errors({ stack: true }), logFormat),
  }),
];

// Write to log files in non-test environments
if (config.nodeEnv !== 'test') {
  transports.push(
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      format: combine(timestamp(), errors({ stack: true }), logFormat),
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
      format: combine(timestamp(), errors({ stack: true }), logFormat),
    })
  );
}

const logger = winston.createLogger({
  level: config.nodeEnv === 'production' ? 'warn' : 'debug',
  transports,
  exitOnError: false,
});

// ── Request / response logger middleware ──────────────────────────────────────

/**
 * Logs incoming requests and outgoing responses including duration.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function requestLogger(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      responseTimeMs: duration,
      ip: req.ip,
    };

    if (res.statusCode >= 500) {
      logger.error('HTTP request', logData);
    } else if (res.statusCode >= 400) {
      logger.warn('HTTP request', logData);
    } else {
      logger.info('HTTP request', logData);
    }
  });

  next();
}

module.exports = { logger, requestLogger };
