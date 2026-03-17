'use strict';

require('dotenv').config();

const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');
const path = require('path');
const winston = require('winston');
const { loadProcessedDocuments } = require('./textProcessor');

// ── Logger ────────────────────────────────────────────────────────────────────

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `${timestamp} [${level.toUpperCase()}] ${message}${extra}`;
    }),
  ),
  transports: [new winston.transports.Console()],
});

// ── Gemini client ─────────────────────────────────────────────────────────────

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  logger.error('GEMINI_API_KEY is not set. Copy .env.example to .env and fill in the key.');
  if (require.main === module) process.exit(1);
}

const genAI = new GoogleGenerativeAI(apiKey || 'placeholder');
const embeddingModel = genAI.getGenerativeModel({ model: 'text-embedding-004' });

// ── Constants ─────────────────────────────────────────────────────────────────

const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 1000;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;
const EMBEDDINGS_OUTPUT_PATH = path.join(__dirname, '..', 'data', 'embeddings.json');

// ── Helpers ───────────────────────────────────────────────────────────────────

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Single embedding ──────────────────────────────────────────────────────────

/**
 * Generates a single embedding vector for the given text using Gemini's
 * `text-embedding-004` model.
 *
 * @param {string} text
 * @returns {Promise<number[]>}
 */
async function generateEmbedding(text) {
  const result = await embeddingModel.embedContent(text);
  return result.embedding.values;
}

// ── Batch embeddings with retry ───────────────────────────────────────────────

/**
 * Generates embeddings for a single chunk with exponential-backoff retry.
 *
 * @param {{ content: string }} chunk
 * @param {number} attempt  current attempt (1-indexed)
 * @returns {Promise<number[]>}
 */
async function generateWithRetry(chunk, attempt = 1) {
  try {
    return await generateEmbedding(chunk.content);
  } catch (err) {
    if (attempt >= MAX_RETRIES) {
      logger.error('Embedding generation failed after max retries', {
        chunkId: chunk.id,
        error: err.message,
      });
      throw err;
    }
    const delay = RETRY_DELAY_MS * attempt;
    logger.warn('Embedding generation failed — retrying', {
      chunkId: chunk.id,
      attempt,
      retryInMs: delay,
    });
    await sleep(delay);
    return generateWithRetry(chunk, attempt + 1);
  }
}

/**
 * Generates embeddings for all chunks in batches.
 * Inserts a short delay between batches to stay within API rate limits.
 *
 * @param {Array<{id: string, content: string}>} chunks
 * @returns {Promise<Array<{chunk: object, embedding: number[]}>>}
 */
async function generateBatchEmbeddings(chunks) {
  const results = [];
  const total = chunks.length;
  let processed = 0;
  let failed = 0;

  logger.info('Starting batch embedding generation', { total, batchSize: BATCH_SIZE });

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(chunks.length / BATCH_SIZE);

    logger.info(`Processing batch ${batchNum}/${totalBatches}`, { size: batch.length });

    const batchResults = await Promise.allSettled(
      batch.map((chunk) => generateWithRetry(chunk)),
    );

    for (let j = 0; j < batch.length; j++) {
      const outcome = batchResults[j];
      if (outcome.status === 'fulfilled') {
        results.push({ chunk: batch[j], embedding: outcome.value });
        processed++;
      } else {
        logger.warn('Skipping chunk due to embedding failure', {
          chunkId: batch[j].id,
          error: outcome.reason?.message,
        });
        failed++;
      }
    }

    logger.info(`Batch ${batchNum} complete`, { processed, failed, remaining: total - processed - failed });

    // Polite delay between batches (skip after last batch)
    if (i + BATCH_SIZE < chunks.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  logger.info('Batch embedding generation complete', { processed, failed, total });
  return results;
}

// ── Persistence ───────────────────────────────────────────────────────────────

/**
 * Serialises the embedding results array to `data/embeddings.json`.
 *
 * Each entry: `{ chunk: ChunkObject, embedding: number[] }`
 *
 * @param {Array<{chunk: object, embedding: number[]}>} embeddings
 */
function saveEmbeddings(embeddings) {
  const dir = path.dirname(EMBEDDINGS_OUTPUT_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(EMBEDDINGS_OUTPUT_PATH, JSON.stringify(embeddings, null, 2), 'utf8');
  logger.info('Embeddings saved', { path: EMBEDDINGS_OUTPUT_PATH, count: embeddings.length });
}

// ── Entry point ───────────────────────────────────────────────────────────────

if (require.main === module) {
  (async () => {
    try {
      logger.info('Loading processed documents…');
      const chunks = loadProcessedDocuments();
      logger.info(`Loaded ${chunks.length} chunk(s)`);

      const embeddings = await generateBatchEmbeddings(chunks);
      saveEmbeddings(embeddings);

      logger.info(`Embedding generator finished. ${embeddings.length} embeddings saved.`);
    } catch (err) {
      logger.error('Embedding generator crashed', { error: err.message });
      process.exit(1);
    }
  })();
}

module.exports = {
  generateEmbedding,
  generateBatchEmbeddings,
  saveEmbeddings,
  EMBEDDINGS_OUTPUT_PATH,
};
