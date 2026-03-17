'use strict';

const { Router } = require('express');
const { sendMessage, submitFeedback } = require('../controllers/chatController');
const {
  validateChatQuery,
  validateFeedback,
  handleValidationErrors,
} = require('../middleware/validation');

const router = Router();

/**
 * POST /api/chat
 * Send a message to the GitLab documentation chatbot.
 */
router.post('/', validateChatQuery, handleValidationErrors, sendMessage);

/**
 * POST /api/chat/feedback
 * Submit thumbs-up/down feedback for an assistant message.
 */
router.post('/feedback', validateFeedback, handleValidationErrors, submitFeedback);

module.exports = router;
