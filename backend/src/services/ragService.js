'use strict';

const NodeCache = require('node-cache');
const { generateEmbedding } = require('./embeddingService');
const vectorStore = require('./vectorStore');
const { generateAnswer, generateFollowUpQuestions } = require('./llmService');
const { logger } = require('../middleware/logger');
const config = require('../utils/config');
const {
  TOP_K_RESULTS,
  MAX_CONTEXT_LENGTH,
  CONFIDENCE_THRESHOLD,
} = require('../utils/constants');
const {
  generateId,
  sanitizeQuery,
  calculateConfidence,
  truncateText,
} = require('../utils/helpers');

// ── Query result cache ────────────────────────────────────────────────────────

const queryCache = new NodeCache({
  stdTTL: config.cacheTtl,
  checkperiod: Math.floor(config.cacheTtl / 4),
  useClones: false,
});

// ── Out-of-scope message ──────────────────────────────────────────────────────

const OUT_OF_SCOPE_RESPONSE = {
  answer:
    "I'm sorry, but that question doesn't appear to be related to GitLab. " +
    'I can only answer questions about GitLab features, configuration, CI/CD pipelines, ' +
    'and the GitLab handbook. Please ask a GitLab-related question.',
  sources: [],
  confidence: 0,
  followUpQuestions: [
    'How do I set up a GitLab CI/CD pipeline?',
    'What is GitLab's approach to DevSecOps?',
    'How do I configure GitLab merge request approvals?',
  ],
};

// ── Keyword guardrail ─────────────────────────────────────────────────────────

const GITLAB_KEYWORDS = [
  'gitlab',
  'git',
  'ci/cd',
  'pipeline',
  'merge request',
  'repository',
  'issue',
  'devops',
  'runner',
  'kubernetes',
  'docker',
  'deployment',
  'branch',
  'commit',
  'webhook',
  'api',
  'scm',
  'handbook',
  'devsecsops',
  'artifact',
  'registry',
  'container',
  'helm',
  'terraform',
  'infrastructure',
  'security',
  'compliance',
  'monitoring',
];

/**
 * Lightweight keyword-based check that the query is GitLab-related.
 * Short queries (≤3 words) are always allowed through to avoid false negatives.
 *
 * @param {string} query
 * @returns {boolean}
 */
function isQueryRelevant(query) {
  const lower = query.toLowerCase();
  const wordCount = lower.split(/\s+/).length;
  if (wordCount <= 3) return true; // let short queries through
  return GITLAB_KEYWORDS.some((kw) => lower.includes(kw));
}

// ── Context formatter ─────────────────────────────────────────────────────────

/**
 * Formats retrieved documents into a context string for the LLM.
 * Respects MAX_CONTEXT_LENGTH to avoid hitting token limits.
 *
 * @param {Array<{document: {content: string, metadata: object}, score: number}>} results
 * @returns {{ contextText: string, sources: object[] }}
 */
function formatContext(results) {
  const sources = [];
  const parts = [];
  let totalLength = 0;

  for (const { document, score } of results) {
    const snippet = document.content || '';
    if (totalLength + snippet.length > MAX_CONTEXT_LENGTH) break;

    parts.push(`[Source: ${document.metadata?.url || 'GitLab Docs'}]\n${snippet}`);
    totalLength += snippet.length;

    sources.push({
      url: document.metadata?.url || '',
      title: document.metadata?.title || 'GitLab Documentation',
      snippet: truncateText(snippet, 200),
      score,
    });
  }

  return { contextText: parts.join('\n\n---\n\n'), sources };
}

// ── Main RAG pipeline ─────────────────────────────────────────────────────────

/**
 * Full RAG pipeline: embed → retrieve → filter → generate → cache.
 *
 * @param {string} rawQuery
 * @param {Array}  [conversationHistory]
 * @returns {Promise<{
 *   answer: string,
 *   sources: object[],
 *   confidence: number,
 *   followUpQuestions: string[],
 *   conversationId: string
 * }>}
 */
async function processQuery(rawQuery, conversationHistory = []) {
  const query = sanitizeQuery(rawQuery);
  if (!query) throw new Error('Query cannot be empty after sanitisation');

  // 1. Relevance guardrail
  if (!isQueryRelevant(query)) {
    logger.info('Query deemed out-of-scope', { query });
    return { ...OUT_OF_SCOPE_RESPONSE, conversationId: generateId() };
  }

  // 2. Cache lookup (skip for conversational queries with history)
  const cacheKey = `q:${query}`;
  if (conversationHistory.length === 0) {
    const cached = queryCache.get(cacheKey);
    if (cached) {
      logger.debug('Cache hit', { query });
      return { ...cached, conversationId: generateId() };
    }
  }

  // 3. Generate query embedding
  logger.debug('Generating query embedding', { query });
  const queryEmbedding = await generateEmbedding(query);

  // 4. Vector search
  const rawResults = vectorStore.search(queryEmbedding, TOP_K_RESULTS);

  // 5. Filter by confidence threshold
  const filteredResults = rawResults.filter((r) => r.score >= CONFIDENCE_THRESHOLD);
  logger.debug('Vector search results', {
    total: rawResults.length,
    filtered: filteredResults.length,
  });

  // 6. No relevant context → out-of-scope
  if (filteredResults.length === 0) {
    logger.info('No relevant context found', { query });
    return {
      answer:
        "I couldn't find relevant information in the GitLab documentation for your query. " +
        'Please try rephrasing, or visit https://docs.gitlab.com for comprehensive documentation.',
      sources: [],
      confidence: 0,
      followUpQuestions: OUT_OF_SCOPE_RESPONSE.followUpQuestions,
      conversationId: generateId(),
    };
  }

  // 7. Format context
  const { contextText, sources } = formatContext(filteredResults);

  // 8. Generate answer from LLM
  const answer = await generateAnswer(query, contextText, conversationHistory);

  // 9. Generate follow-up questions (non-blocking; failures return [])
  const followUpQuestions = await generateFollowUpQuestions(query, answer);

  // 10. Compute confidence
  const confidence = calculateConfidence(filteredResults.map((r) => r.score));

  const result = { answer, sources, confidence, followUpQuestions };

  // 11. Cache result (only for standalone queries)
  if (conversationHistory.length === 0) {
    queryCache.set(cacheKey, result);
  }

  return { ...result, conversationId: generateId() };
}

module.exports = { processQuery, isQueryRelevant };
