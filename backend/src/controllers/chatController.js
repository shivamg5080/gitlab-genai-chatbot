'use strict';

const ragService = require('../services/ragService');
const { Feedback, feedbackStore } = require('../models/Feedback');
const { logger } = require('../middleware/logger');
const { HTTP_STATUS } = require('../utils/constants');

/**
 * POST /api/chat
 *
 * Accepts a user query (and optional conversation history), runs the RAG
 * pipeline, and returns the generated answer with sources and metadata.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function sendMessage(req, res, next) {
  try {
    const { query, conversationHistory = [] } = req.body;

    logger.info('Chat request received', {
      queryLength: query.length,
      historyLength: conversationHistory.length,
    });

    const result = await ragService.processQuery(query, conversationHistory);

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data: {
        answer: result.answer,
        sources: result.sources,
        confidence: result.confidence,
        followUpQuestions: result.followUpQuestions,
        conversationId: result.conversationId,
      },
    });
  } catch (err) {
    logger.error('sendMessage error', { message: err.message });
    next(err);
  }
}

/**
 * POST /api/chat/feedback
 *
 * Stores a thumbs-up/down rating (and optional comment) for a specific message.
 *
 * @param {import('express').Request}  req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
async function submitFeedback(req, res, next) {
  try {
    const { messageId, rating, comment = '' } = req.body;

    const feedback = new Feedback(messageId, rating, comment);
    feedbackStore.add(feedback);

    logger.info('Feedback stored', { messageId, rating });

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data: {
        message: 'Feedback received. Thank you!',
        feedbackId: feedback.id,
      },
    });
  } catch (err) {
    logger.error('submitFeedback error', { message: err.message });
    next(err);
  }
}

module.exports = { sendMessage, submitFeedback };
