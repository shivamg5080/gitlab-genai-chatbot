'use strict';

/** Maximum number of documents returned from the vector search. */
const TOP_K_RESULTS = 4;

/** Target character length for each text chunk during ingestion. */
const CHUNK_SIZE = 400;

/** Character overlap between consecutive chunks to preserve context. */
const CHUNK_OVERLAP = 50;

/** Maximum total characters of context passed to the LLM. */
const MAX_CONTEXT_LENGTH = 4000;

/** Maximum number of prior turns kept in conversation history. */
const MAX_HISTORY_LENGTH = 10;

/**
 * Minimum cosine-similarity score for a retrieved chunk to be included
 * in the LLM context.  Range 0–1; higher = stricter.
 */
const CONFIDENCE_THRESHOLD = 0.3;

/** Gemini model used for text embeddings. */
const EMBEDDING_MODEL = 'text-embedding-004';

/** Gemini model used for response generation. */
const GENERATION_MODEL = 'gemini-1.5-flash';

/**
 * GitLab documentation URLs that are scraped and indexed during ingestion.
 */
const GITLAB_URLS = [
  'https://about.gitlab.com/handbook/',
  'https://about.gitlab.com/direction/',
  'https://docs.gitlab.com/ee/user/',
  'https://docs.gitlab.com/ee/ci/',
  'https://docs.gitlab.com/ee/administration/',
];

/** Canonical HTTP status codes used throughout the application. */
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

module.exports = {
  TOP_K_RESULTS,
  CHUNK_SIZE,
  CHUNK_OVERLAP,
  MAX_CONTEXT_LENGTH,
  MAX_HISTORY_LENGTH,
  CONFIDENCE_THRESHOLD,
  EMBEDDING_MODEL,
  GENERATION_MODEL,
  GITLAB_URLS,
  HTTP_STATUS,
};
