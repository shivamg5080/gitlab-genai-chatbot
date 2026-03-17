'use strict';

const { v4: uuidv4 } = require('uuid');

/**
 * Generates a cryptographically random UUID v4.
 * @returns {string}
 */
function generateId() {
  return uuidv4();
}

/**
 * Truncates text to maxLength characters and appends '…' when truncated.
 * @param {string} text
 * @param {number} maxLength
 * @returns {string}
 */
function truncateText(text, maxLength) {
  if (!text || text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}…`;
}

/**
 * Strips characters that could interfere with prompts or storage,
 * then collapses whitespace and trims the result.
 * @param {string} query
 * @returns {string}
 */
function sanitizeQuery(query) {
  if (!query || typeof query !== 'string') return '';
  return query
    .replace(/[<>{}[\]\\]/g, '')   // remove potentially dangerous chars
    .replace(/\s+/g, ' ')           // collapse whitespace
    .trim();
}

/**
 * Calculates the average of an array of similarity scores.
 * Returns 0 for an empty array.
 * @param {number[]} scores
 * @returns {number}
 */
function calculateConfidence(scores) {
  if (!scores || scores.length === 0) return 0;
  const sum = scores.reduce((acc, s) => acc + s, 0);
  return sum / scores.length;
}

/**
 * Returns the current date/time as an ISO 8601 string.
 * @returns {string}
 */
function formatTimestamp() {
  return new Date().toISOString();
}

/**
 * Splits an array into consecutive chunks of the given size.
 * @template T
 * @param {T[]} array
 * @param {number} size
 * @returns {T[][]}
 */
function chunkArray(array, size) {
  if (!array || array.length === 0) return [];
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

module.exports = {
  generateId,
  truncateText,
  sanitizeQuery,
  calculateConfidence,
  formatTimestamp,
  chunkArray,
};
