'use strict';

const fs = require('fs');
const path = require('path');
const { logger } = require('../middleware/logger');
const config = require('../utils/config');

// ── FAISS with graceful fallback ──────────────────────────────────────────────

let FaissIndex = null;
let useFaiss = false;

try {
  // faiss-node may not be available in all environments (e.g. Windows CI)
  // eslint-disable-next-line global-require
  const faissNode = require('faiss-node');
  FaissIndex = faissNode.IndexFlatIP; // Inner-product = cosine on normalised vectors
  useFaiss = true;
  logger.info('FAISS native module loaded successfully');
} catch (err) {
  logger.warn('faiss-node not available – falling back to in-memory cosine search', {
    reason: err.message,
  });
}

// ── In-memory cosine similarity fallback ─────────────────────────────────────

/**
 * Computes the cosine similarity between two vectors.
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 */
function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Normalises a vector to unit length (required for FAISS IndexFlatIP to act
 * as cosine similarity).
 * @param {number[]} vec
 * @returns {number[]}
 */
function normalise(vec) {
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  return norm === 0 ? vec : vec.map((v) => v / norm);
}

// ── VectorStore ───────────────────────────────────────────────────────────────

/** @type {any|null} FAISS index instance */
let faissIndex = null;

/** @type {Array<{content: string, metadata: object, embedding: number[]}>} */
let documents = [];

/** Dimension of the embedding vectors (set on first add). */
let dimension = 0;

/**
 * Resolves an absolute path relative to the project root.
 * @param {string} p
 * @returns {string}
 */
function resolvePath(p) {
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
}

/**
 * Loads documents from the JSON file on disk if it exists.
 */
function loadDocuments() {
  const docPath = resolvePath(config.documentsPath);
  if (!fs.existsSync(docPath)) {
    logger.info('No existing documents file found; starting with empty store');
    return;
  }
  try {
    const raw = fs.readFileSync(docPath, 'utf8');
    documents = JSON.parse(raw);
    logger.info(`Loaded ${documents.length} documents from ${docPath}`);
  } catch (err) {
    logger.error('Failed to load documents', { message: err.message });
  }
}

/**
 * Persists the current documents array to disk.
 */
function saveDocuments() {
  const docPath = resolvePath(config.documentsPath);
  const dir = path.dirname(docPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(docPath, JSON.stringify(documents, null, 2), 'utf8');
    logger.info(`Saved ${documents.length} documents to ${docPath}`);
  } catch (err) {
    logger.error('Failed to save documents', { message: err.message });
  }
}

/**
 * Initialises the FAISS index for the given dimension.
 * @param {number} dim
 */
function initFaissIndex(dim) {
  if (!useFaiss) return;
  faissIndex = new FaissIndex(dim);
  logger.info(`FAISS index initialised with dimension ${dim}`);
}

/**
 * Adds documents (with pre-computed embeddings) to the store.
 * @param {Array<{content: string, metadata?: object, embedding: number[]}>} newDocs
 */
function addDocuments(newDocs) {
  if (!newDocs || newDocs.length === 0) return;

  for (const doc of newDocs) {
    if (!doc.embedding || !Array.isArray(doc.embedding)) {
      logger.warn('Skipping document without embedding');
      continue;
    }

    // Set dimension from first document
    if (dimension === 0) {
      dimension = doc.embedding.length;
      if (useFaiss) initFaissIndex(dimension);
    }

    const normVec = normalise(doc.embedding);

    if (useFaiss && faissIndex) {
      faissIndex.add(normVec);
    }

    documents.push({
      content: doc.content,
      metadata: doc.metadata || {},
      embedding: normVec,
    });
  }

  logger.info(`Added ${newDocs.length} documents. Total: ${documents.length}`);
}

/**
 * Searches the store for the k most similar documents to queryEmbedding.
 *
 * @param {number[]} queryEmbedding
 * @param {number}   k
 * @returns {Array<{document: object, score: number}>}
 */
function search(queryEmbedding, k) {
  if (documents.length === 0) return [];

  const normQuery = normalise(queryEmbedding);
  const effectiveK = Math.min(k, documents.length);

  if (useFaiss && faissIndex) {
    try {
      const { labels, distances } = faissIndex.search(normQuery, effectiveK);
      return labels.map((idx, i) => ({
        document: documents[idx],
        score: distances[i],
      }));
    } catch (err) {
      logger.warn('FAISS search failed, falling back to cosine search', { message: err.message });
    }
  }

  // In-memory cosine similarity fallback
  const scored = documents.map((doc, idx) => ({
    idx,
    score: cosineSimilarity(normQuery, doc.embedding),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, effectiveK).map(({ idx, score }) => ({
    document: documents[idx],
    score,
  }));
}

/**
 * Returns the number of indexed documents.
 * @returns {number}
 */
function getDocumentCount() {
  return documents.length;
}

/**
 * Initialises the vector store by loading any persisted documents.
 * Call once at application startup.
 */
function initialize() {
  loadDocuments();

  // If documents were loaded and FAISS is available, re-build the in-memory index
  if (documents.length > 0 && useFaiss && documents[0].embedding) {
    dimension = documents[0].embedding.length;
    initFaissIndex(dimension);
    for (const doc of documents) {
      // Re-normalise on load to ensure unit-length vectors regardless of how
      // they were persisted.
      faissIndex.add(normalise(doc.embedding));
    }
    logger.info(`Re-indexed ${documents.length} documents into FAISS`);
  }
}

module.exports = {
  initialize,
  loadDocuments,
  saveDocuments,
  addDocuments,
  search,
  getDocumentCount,
};
