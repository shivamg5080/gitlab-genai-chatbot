'use strict';

const { Router } = require('express');
const { getHealth, getDetailedHealth } = require('../controllers/healthController');

const router = Router();

/**
 * GET /api/health
 * Lightweight liveness probe.
 */
router.get('/', getHealth);

/**
 * GET /api/health/detailed
 * Readiness probe with service diagnostics.
 */
router.get('/detailed', getDetailedHealth);

module.exports = router;
