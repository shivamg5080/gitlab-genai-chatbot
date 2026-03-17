'use strict';

const vectorStore = require('../services/vectorStore');
const { logger } = require('../middleware/logger');
const { HTTP_STATUS } = require('../utils/constants');

const startTime = new Date();

/**
 * GET /api/health
 *
 * Lightweight liveness probe suitable for container orchestrators.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 */
function getHealth(req, res) {
  res.status(HTTP_STATUS.OK).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
  });
}

/**
 * GET /api/health/detailed
 *
 * Readiness probe with additional service diagnostics.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 */
function getDetailedHealth(req, res) {
  const uptimeSeconds = Math.floor((Date.now() - startTime.getTime()) / 1000);
  const documentCount = vectorStore.getDocumentCount();
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);

  const services = {
    vectorStore: {
      status: 'ok',
      documentCount,
      indexed: documentCount > 0,
    },
    llm: {
      status: geminiConfigured ? 'ok' : 'degraded',
      configured: geminiConfigured,
      note: geminiConfigured ? undefined : 'GEMINI_API_KEY is not set',
    },
  };

  const allOk = Object.values(services).every((s) => s.status === 'ok');

  logger.debug('Detailed health check requested', { documentCount, geminiConfigured });

  res.status(allOk ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE).json({
    status: allOk ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds,
    services,
    memory: {
      heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
    },
  });
}

module.exports = { getHealth, getDetailedHealth };
