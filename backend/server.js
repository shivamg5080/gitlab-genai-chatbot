'use strict';

require('dotenv').config();

const app = require('./src/index');
const { logger } = require('./src/middleware/logger');
const config = require('./src/utils/config');

const PORT = config.port;

const server = app.listen(PORT, () => {
  logger.info(`Server running in ${config.nodeEnv} mode on port ${PORT}`);
});

// Graceful shutdown on unhandled rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection', { reason, promise });
  server.close(() => {
    logger.error('Server closed due to unhandled rejection');
    process.exit(1);
  });
});

// Graceful shutdown on uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { message: err.message, stack: err.stack });
  server.close(() => {
    logger.error('Server closed due to uncaught exception');
    process.exit(1);
  });
});

// Handle SIGTERM for container/orchestration environments
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

module.exports = server;
