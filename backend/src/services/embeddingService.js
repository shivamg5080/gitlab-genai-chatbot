'use strict';

const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../utils/config');
const { logger } = require('../middleware/logger');
const { EMBEDDING_MODEL } = require('../utils/constants');
const { chunkArray } = require('../utils/helpers');

const genAI = new GoogleGenerativeAI(config.geminiApiKey);
const embeddingModel = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });

/** Delay helper used for exponential back-off. */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Generates a single embedding vector for the provided text.
 * Retries up to 3 times with exponential back-off on rate-limit errors.
 *
 * @param {string} text
 * @param {number} [retries=3]
 * @returns {Promise<number[]>}
 */
async function generateEmbedding(text, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const result = await embeddingModel.embedContent(text);
      return result.embedding.values;
    } catch (err) {
      const isRateLimit = err.message?.includes('429') || err.message?.toLowerCase().includes('rate');
      if (isRateLimit && attempt < retries) {
        const backoffMs = Math.pow(2, attempt) * 1000; // 2s, 4s, 8s …
        logger.warn(`Embedding rate-limited. Retrying in ${backoffMs}ms (attempt ${attempt}/${retries})`);
        await sleep(backoffMs);
      } else {
        logger.error('generateEmbedding failed', { message: err.message, attempt });
        throw new Error(`Failed to generate embedding: ${err.message}`);
      }
    }
  }
}

/**
 * Generates embeddings for multiple texts in batches of 10 to stay within
 * API rate limits.  Each batch is separated by a short pause.
 *
 * @param {string[]} texts
 * @returns {Promise<number[][]>}
 */
async function generateBatchEmbeddings(texts) {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const BATCH_SIZE = 10;
  const INTER_BATCH_DELAY_MS = 500;
  const batches = chunkArray(texts, BATCH_SIZE);
  const allEmbeddings = [];

  for (let i = 0; i < batches.length; i++) {
    logger.debug(`Embedding batch ${i + 1}/${batches.length} (${batches[i].length} texts)`);
    const batchEmbeddings = await Promise.all(batches[i].map((t) => generateEmbedding(t)));
    allEmbeddings.push(...batchEmbeddings);

    if (i < batches.length - 1) {
      await sleep(INTER_BATCH_DELAY_MS);
    }
  }

  return allEmbeddings;
}

module.exports = { generateEmbedding, generateBatchEmbeddings };
