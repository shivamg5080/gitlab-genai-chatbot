'use strict';

/**
 * Main orchestration script for the GitLab GenAI Chatbot data ingestion pipeline.
 *
 * Pipeline stages:
 *   1. Scrape  — fetch GitLab documentation pages and save raw JSON
 *   2. Process — clean and chunk raw text into overlapping segments
 *   3. Embed   — generate Gemini text embeddings for every chunk
 *   4. Index   — build a FAISS vector index and copy artefacts to the backend
 *
 * Usage:
 *   node src/index.js                    # full pipeline
 *   node src/index.js --skip-scrape      # skip scraping (reuse existing raw data)
 *   node src/index.js --skip-process     # skip scraping + processing
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const winston = require('winston');

const { scrapeAll } = require('./scraper');
const { processAll } = require('./textProcessor');
const { generateBatchEmbeddings, saveEmbeddings, EMBEDDINGS_OUTPUT_PATH } = require('./embeddingGenerator');
const { buildIndex, saveToBackend } = require('./vectorStore');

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

// ── CLI flags ─────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const SKIP_SCRAPE = args.includes('--skip-scrape') || args.includes('--skip-process');
const SKIP_PROCESS = args.includes('--skip-process');

// ── Helpers ───────────────────────────────────────────────────────────────────

function banner(step, label) {
  const line = '─'.repeat(60);
  logger.info(`\n${line}\n  Step ${step}: ${label}\n${line}`);
}

// ── Pipeline ──────────────────────────────────────────────────────────────────

async function runPipeline() {
  const pipelineStart = Date.now();

  logger.info('╔══════════════════════════════════════════════════════════╗');
  logger.info('║   GitLab GenAI Chatbot — Data Ingestion Pipeline         ║');
  logger.info('╚══════════════════════════════════════════════════════════╝');

  // ── Step 1: Scrape ──────────────────────────────────────────────────────────
  let rawDocuments = [];

  if (SKIP_SCRAPE) {
    logger.info('Step 1: Scraping — SKIPPED (--skip-scrape flag set)');
  } else {
    banner(1, 'Scraping GitLab documentation pages');
    const t0 = Date.now();
    rawDocuments = await scrapeAll();
    logger.info(`Step 1 complete in ${((Date.now() - t0) / 1000).toFixed(1)}s`, {
      documents: rawDocuments.length,
    });
  }

  // ── Step 2: Process ─────────────────────────────────────────────────────────
  let chunks = [];

  if (SKIP_PROCESS) {
    logger.info('Step 2: Processing — SKIPPED (--skip-process flag set)');
    // Load previously processed chunks so we can still embed + index
    const { loadProcessedDocuments } = require('./textProcessor');
    chunks = loadProcessedDocuments();
    logger.info(`Loaded ${chunks.length} existing chunk(s) from disk`);
  } else {
    banner(2, 'Cleaning and chunking documents');
    const t0 = Date.now();
    chunks = await processAll();
    logger.info(`Step 2 complete in ${((Date.now() - t0) / 1000).toFixed(1)}s`, {
      totalChunks: chunks.length,
    });
  }

  if (chunks.length === 0) {
    throw new Error('No chunks produced. Aborting pipeline.');
  }

  // ── Step 3: Embed ───────────────────────────────────────────────────────────
  banner(3, 'Generating Gemini embeddings');
  const t2 = Date.now();
  const embeddingsData = await generateBatchEmbeddings(chunks);
  saveEmbeddings(embeddingsData);
  logger.info(`Step 3 complete in ${((Date.now() - t2) / 1000).toFixed(1)}s`, {
    embeddings: embeddingsData.length,
  });

  // ── Step 4: Build vector store ──────────────────────────────────────────────
  banner(4, 'Building FAISS vector index');
  const t3 = Date.now();
  await buildIndex(embeddingsData);
  await saveToBackend();
  logger.info(`Step 4 complete in ${((Date.now() - t3) / 1000).toFixed(1)}s`);

  // ── Summary ─────────────────────────────────────────────────────────────────
  const totalSec = ((Date.now() - pipelineStart) / 1000).toFixed(1);

  logger.info('\n╔══════════════════════════════════════════════════════════╗');
  logger.info('║   Pipeline Complete                                       ║');
  logger.info('╚══════════════════════════════════════════════════════════╝');
  logger.info('Summary', {
    documentsScraped: rawDocuments.length || '(skipped)',
    totalChunks: chunks.length,
    embeddingsGenerated: embeddingsData.length,
    totalTimeSec: totalSec,
  });
  logger.info('Next step: start the backend server with `npm run dev` (in backend/)');
}

// ── Run ───────────────────────────────────────────────────────────────────────

runPipeline().catch((err) => {
  logger.error('Pipeline failed', { error: err.message, stack: err.stack });
  process.exit(1);
});
