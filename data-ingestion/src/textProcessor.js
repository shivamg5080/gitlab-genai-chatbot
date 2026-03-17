'use strict';

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const winston = require('winston');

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

// ── Paths ─────────────────────────────────────────────────────────────────────

const RAW_DATA_DIR = path.join(__dirname, '..', 'data', 'raw');
const PROCESSED_DATA_DIR = path.join(__dirname, '..', 'data', 'processed');

// ── Text cleaning ─────────────────────────────────────────────────────────────

/**
 * Normalises a raw text string scraped from HTML:
 *   - collapses runs of whitespace / line-breaks to a single space
 *   - removes common zero-width and control characters
 *   - trims leading/trailing whitespace
 *
 * @param {string} text
 * @returns {string}
 */
function cleanText(text) {
  if (!text || typeof text !== 'string') return '';

  return text
    // Remove zero-width, non-breaking and other invisible Unicode characters
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    // Collapse multiple newlines to a single newline
    .replace(/\n{3,}/g, '\n\n')
    // Replace tabs with a single space
    .replace(/\t/g, ' ')
    // Collapse multiple spaces to one
    .replace(/ {2,}/g, ' ')
    // Strip leading/trailing whitespace from each line
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
}

// ── Text chunking ─────────────────────────────────────────────────────────────

/**
 * Splits `text` into overlapping word-based chunks.
 *
 * Using word count (rather than characters) produces more stable chunk
 * boundaries that are better aligned with LLM token limits.
 *
 * @param {string}  text
 * @param {number}  [chunkSize=400]   target words per chunk
 * @param {number}  [overlap=50]      words of overlap between consecutive chunks
 * @returns {string[]}
 */
function chunkText(text, chunkSize = 400, overlap = 50) {
  const words = text.split(/\s+/).filter(Boolean);

  if (words.length <= chunkSize) {
    return [text];
  }

  const chunks = [];
  let start = 0;

  while (start < words.length) {
    const end = Math.min(start + chunkSize, words.length);
    chunks.push(words.slice(start, end).join(' '));

    // Advance by (chunkSize - overlap) so consecutive chunks share `overlap` words
    start += chunkSize - overlap;

    // Safety: avoid infinite loop on very small overlap values
    if (start >= words.length) break;
  }

  return chunks;
}

// ── Document processing ───────────────────────────────────────────────────────

/**
 * Cleans and chunks a single scraped document, attaching provenance metadata
 * to every chunk.
 *
 * @param {{ url: string, title: string, content: string, scrapedAt: string }} doc
 * @returns {Array<{
 *   id: string,
 *   content: string,
 *   source_url: string,
 *   source_title: string,
 *   chunk_index: number,
 *   word_count: number
 * }>}
 */
function processDocument(doc) {
  const cleaned = cleanText(doc.content || '');

  if (!cleaned || cleaned.length < 50) {
    logger.warn('Document too short after cleaning — skipping', { url: doc.url });
    return [];
  }

  const rawChunks = chunkText(cleaned);

  return rawChunks.map((chunkContent, idx) => ({
    id: crypto
      .createHash('sha1')
      .update(`${doc.url}::${idx}`)
      .digest('hex')
      .slice(0, 16),
    content: chunkContent,
    source_url: doc.url,
    source_title: doc.title || doc.url,
    chunk_index: idx,
    word_count: chunkContent.split(/\s+/).length,
  }));
}

// ── Batch processing ──────────────────────────────────────────────────────────

/**
 * Reads all JSON files from `data/raw/`, processes them, and writes the
 * resulting chunks to individual JSON files in `data/processed/`.
 *
 * @returns {Promise<Array>} all generated chunks
 */
async function processAll() {
  if (!fs.existsSync(RAW_DATA_DIR)) {
    throw new Error(`Raw data directory not found: ${RAW_DATA_DIR}. Run the scraper first.`);
  }

  if (!fs.existsSync(PROCESSED_DATA_DIR)) {
    fs.mkdirSync(PROCESSED_DATA_DIR, { recursive: true });
  }

  const rawFiles = fs.readdirSync(RAW_DATA_DIR).filter((f) => f.endsWith('.json'));

  if (rawFiles.length === 0) {
    throw new Error('No raw JSON files found. Run the scraper first.');
  }

  logger.info('Processing raw documents', { count: rawFiles.length });

  const allChunks = [];

  for (const file of rawFiles) {
    const filepath = path.join(RAW_DATA_DIR, file);
    let doc;

    try {
      doc = JSON.parse(fs.readFileSync(filepath, 'utf8'));
    } catch (err) {
      logger.error('Failed to parse raw file — skipping', { file, error: err.message });
      continue;
    }

    const chunks = processDocument(doc);
    logger.info('Processed document', { file, chunks: chunks.length });
    allChunks.push(...chunks);

    // Save per-document processed file
    const outFile = path.join(PROCESSED_DATA_DIR, file);
    fs.writeFileSync(outFile, JSON.stringify(chunks, null, 2), 'utf8');
  }

  // Also save a single consolidated file for convenience
  const consolidatedPath = path.join(PROCESSED_DATA_DIR, '_all_chunks.json');
  fs.writeFileSync(consolidatedPath, JSON.stringify(allChunks, null, 2), 'utf8');

  logger.info('Text processing complete', {
    documents: rawFiles.length,
    totalChunks: allChunks.length,
    avgChunkWords: Math.round(
      allChunks.reduce((s, c) => s + c.word_count, 0) / (allChunks.length || 1),
    ),
  });

  return allChunks;
}

/**
 * Reads all processed chunk files and returns a flat array of chunks.
 * @returns {Array}
 */
function loadProcessedDocuments() {
  const consolidated = path.join(PROCESSED_DATA_DIR, '_all_chunks.json');
  if (fs.existsSync(consolidated)) {
    return JSON.parse(fs.readFileSync(consolidated, 'utf8'));
  }

  if (!fs.existsSync(PROCESSED_DATA_DIR)) {
    throw new Error(`Processed data directory not found: ${PROCESSED_DATA_DIR}.`);
  }

  const files = fs.readdirSync(PROCESSED_DATA_DIR).filter((f) => f.endsWith('.json'));
  const allChunks = [];

  for (const file of files) {
    const chunks = JSON.parse(fs.readFileSync(path.join(PROCESSED_DATA_DIR, file), 'utf8'));
    allChunks.push(...(Array.isArray(chunks) ? chunks : []));
  }

  return allChunks;
}

// ── Entry point ───────────────────────────────────────────────────────────────

if (require.main === module) {
  processAll()
    .then((chunks) => {
      logger.info(`Text processor finished. Generated ${chunks.length} chunk(s).`);
    })
    .catch((err) => {
      logger.error('Text processor crashed', { error: err.message });
      process.exit(1);
    });
}

module.exports = { cleanText, chunkText, processDocument, processAll, loadProcessedDocuments };
