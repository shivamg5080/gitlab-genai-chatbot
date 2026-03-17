'use strict';

require('dotenv').config();

const fs = require('fs');
const path = require('path');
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

const EMBEDDINGS_PATH = path.join(__dirname, '..', 'data', 'embeddings.json');

// Destination paths inside the backend — configurable via environment
const BACKEND_VECTOR_DIR =
  process.env.VECTOR_STORE_DIR ||
  path.join(__dirname, '..', '..', 'backend', 'vectors');
const BACKEND_FAISS_PATH =
  process.env.VECTOR_STORE_PATH ||
  path.join(BACKEND_VECTOR_DIR, 'faiss.index');
const BACKEND_DOCS_PATH =
  process.env.DOCUMENTS_PATH ||
  path.join(BACKEND_VECTOR_DIR, 'documents.json');

// ── FAISS builder ─────────────────────────────────────────────────────────────

/**
 * Attempts to build a FAISS flat-L2 index from the provided embeddings data.
 *
 * If the `faiss-node` native module is unavailable (e.g., no pre-built binary
 * for the current platform), the function falls back gracefully to saving the
 * embeddings as a plain JSON file.  The backend's `vectorStore.js` already
 * handles both formats.
 *
 * @param {Array<{chunk: object, embedding: number[]}>} embeddingsData
 * @returns {{ indexPath: string, documentsPath: string }}
 */
async function buildIndex(embeddingsData) {
  if (!embeddingsData || embeddingsData.length === 0) {
    throw new Error('No embeddings data provided — cannot build index.');
  }

  const dimension = embeddingsData[0].embedding.length;
  logger.info('Building vector index', { vectors: embeddingsData.length, dimension });

  const outputDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const indexPath = path.join(outputDir, 'faiss.index');
  const documentsPath = path.join(outputDir, 'documents.json');

  // Extract parallel arrays expected by the backend vectorStore
  const vectors = embeddingsData.map((e) => e.embedding);
  const documents = embeddingsData.map((e) => ({
    content: e.chunk.content,
    metadata: {
      url: e.chunk.source_url,
      title: e.chunk.source_title,
      chunkIndex: e.chunk.chunk_index,
      wordCount: e.chunk.word_count,
    },
  }));

  // ── Try FAISS ──────────────────────────────────────────────────────────────
  let usedFaiss = false;
  try {
    // Dynamic require so the script still runs on platforms without FAISS binaries
    const { IndexFlatL2 } = require('faiss-node');
    const index = new IndexFlatL2(dimension);

    // faiss-node expects a flat Float32Array of all vectors concatenated
    const flat = new Float32Array(vectors.length * dimension);
    for (let i = 0; i < vectors.length; i++) {
      flat.set(vectors[i], i * dimension);
    }
    index.add(flat);
    index.write(indexPath);

    logger.info('FAISS index built and saved', { path: indexPath, vectors: index.ntotal() });
    usedFaiss = true;
  } catch (err) {
    logger.warn('FAISS build failed — falling back to flat JSON index', {
      reason: err.message,
    });
  }

  // ── Flat JSON fallback ─────────────────────────────────────────────────────
  if (!usedFaiss) {
    // Save vectors alongside documents so the backend can do cosine search in memory
    const flatIndex = { dimension, vectors, createdAt: new Date().toISOString() };
    fs.writeFileSync(indexPath + '.json', JSON.stringify(flatIndex), 'utf8');
    logger.info('Flat JSON index saved', { path: indexPath + '.json' });
  }

  // Always save the documents manifest (used by both FAISS and fallback paths)
  fs.writeFileSync(documentsPath, JSON.stringify(documents, null, 2), 'utf8');
  logger.info('Documents manifest saved', { path: documentsPath, count: documents.length });

  return { indexPath: usedFaiss ? indexPath : indexPath + '.json', documentsPath };
}

// ── Backend sync ──────────────────────────────────────────────────────────────

/**
 * Copies the built index and documents manifest from `data/` into
 * `../backend/vectors/` so the backend server picks them up on next start.
 */
async function saveToBackend() {
  if (!fs.existsSync(BACKEND_VECTOR_DIR)) {
    fs.mkdirSync(BACKEND_VECTOR_DIR, { recursive: true });
  }

  const dataDir = path.join(__dirname, '..', 'data');

  // Copy FAISS binary or JSON fallback
  const faissPath = path.join(dataDir, 'faiss.index');
  const faissFallback = faissPath + '.json';

  if (fs.existsSync(faissPath)) {
    fs.copyFileSync(faissPath, BACKEND_FAISS_PATH);
    logger.info('Copied FAISS index to backend', { dest: BACKEND_FAISS_PATH });
  } else if (fs.existsSync(faissFallback)) {
    fs.copyFileSync(faissFallback, BACKEND_FAISS_PATH + '.json');
    logger.info('Copied flat JSON index to backend', { dest: BACKEND_FAISS_PATH + '.json' });
  } else {
    logger.warn('No index file found to copy to backend.');
  }

  // Copy documents manifest
  const docsPath = path.join(dataDir, 'documents.json');
  if (fs.existsSync(docsPath)) {
    fs.copyFileSync(docsPath, BACKEND_DOCS_PATH);
    logger.info('Copied documents manifest to backend', { dest: BACKEND_DOCS_PATH });
  } else {
    logger.warn('No documents.json found to copy to backend.');
  }
}

// ── Entry point ───────────────────────────────────────────────────────────────

if (require.main === module) {
  (async () => {
    try {
      if (!fs.existsSync(EMBEDDINGS_PATH)) {
        throw new Error(`embeddings.json not found at ${EMBEDDINGS_PATH}. Run the embedding generator first.`);
      }

      const embeddingsData = JSON.parse(fs.readFileSync(EMBEDDINGS_PATH, 'utf8'));
      logger.info(`Loaded ${embeddingsData.length} embeddings`);

      await buildIndex(embeddingsData);
      await saveToBackend();

      logger.info('Vector store build complete.');
    } catch (err) {
      logger.error('Vector store builder crashed', { error: err.message });
      process.exit(1);
    }
  })();
}

module.exports = { buildIndex, saveToBackend };
