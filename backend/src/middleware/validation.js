'use strict';

const { body, validationResult } = require('express-validator');
const { HTTP_STATUS } = require('../utils/constants');

// ── Validation rule sets ──────────────────────────────────────────────────────

/**
 * Validates the POST /api/chat request body.
 * - query: required string, 1–1000 chars
 * - conversationHistory: optional array of message objects
 */
const validateChatQuery = [
  body('query')
    .exists({ checkFalsy: true })
    .withMessage('query is required')
    .isString()
    .withMessage('query must be a string')
    .isLength({ min: 1, max: 1000 })
    .withMessage('query must be between 1 and 1000 characters')
    .trim(),

  body('conversationHistory')
    .optional()
    .isArray()
    .withMessage('conversationHistory must be an array'),

  body('conversationHistory.*.role')
    .optional()
    .isIn(['user', 'assistant', 'system'])
    .withMessage('Each history entry must have a valid role'),

  body('conversationHistory.*.content')
    .optional()
    .isString()
    .withMessage('Each history entry content must be a string'),
];

/**
 * Validates the POST /api/chat/feedback request body.
 * - messageId: required string
 * - rating: required, 'up' or 'down'
 * - comment: optional string, max 500 chars
 */
const validateFeedback = [
  body('messageId')
    .exists({ checkFalsy: true })
    .withMessage('messageId is required')
    .isString()
    .withMessage('messageId must be a string'),

  body('rating')
    .exists({ checkFalsy: true })
    .withMessage('rating is required')
    .isIn(['up', 'down'])
    .withMessage("rating must be 'up' or 'down'"),

  body('comment')
    .optional()
    .isString()
    .withMessage('comment must be a string')
    .isLength({ max: 500 })
    .withMessage('comment must not exceed 500 characters'),
];

// ── Error aggregator middleware ───────────────────────────────────────────────

/**
 * Collects express-validator errors and returns a 400 response if any exist.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      error: {
        message: 'Validation failed',
        details: errors.array().map((e) => ({ field: e.path, message: e.msg })),
      },
    });
  }
  next();
}

module.exports = { validateChatQuery, validateFeedback, handleValidationErrors };
