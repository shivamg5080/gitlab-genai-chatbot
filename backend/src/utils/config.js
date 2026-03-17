'use strict';

/**
 * Centralised configuration read from environment variables.
 * All env vars are read once at startup so misconfiguration fails fast.
 */
const config = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',

  // Gemini / Google AI
  geminiApiKey: process.env.GEMINI_API_KEY || '',

  // CORS
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',

  // Rate limiting
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000,
  rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,

  // Cache
  cacheTtl: parseInt(process.env.CACHE_TTL, 10) || 3600,

  // Vector store / documents
  vectorStorePath: process.env.VECTOR_STORE_PATH || './vectors/faiss.index',
  documentsPath: process.env.DOCUMENTS_PATH || './vectors/documents.json',
};

module.exports = config;
