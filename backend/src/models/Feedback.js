'use strict';

const { generateId, formatTimestamp } = require('../utils/helpers');

/** Valid rating values. */
const VALID_RATINGS = ['up', 'down'];

/**
 * Represents user feedback on a single assistant message.
 */
class Feedback {
  /**
   * @param {string} messageId - ID of the message being rated
   * @param {string} rating    - 'up' | 'down'
   * @param {string} [comment] - Optional free-text comment
   * @param {string} [timestamp]
   */
  constructor(messageId, rating, comment = '', timestamp) {
    if (!messageId || typeof messageId !== 'string') {
      throw new Error('messageId must be a non-empty string');
    }
    if (!VALID_RATINGS.includes(rating)) {
      throw new Error(`Invalid rating "${rating}". Must be one of: ${VALID_RATINGS.join(', ')}`);
    }

    this.id = generateId();
    this.messageId = messageId;
    this.rating = rating;
    this.comment = typeof comment === 'string' ? comment.trim() : '';
    this.timestamp = timestamp || formatTimestamp();
  }

  /** Serialises the feedback to a plain object. */
  toJSON() {
    return {
      id: this.id,
      messageId: this.messageId,
      rating: this.rating,
      comment: this.comment,
      timestamp: this.timestamp,
    };
  }

  /**
   * Deserialises a plain object back into a Feedback instance.
   * @param {object} json
   * @returns {Feedback}
   */
  static fromJSON(json) {
    const fb = new Feedback(json.messageId, json.rating, json.comment, json.timestamp);
    if (json.id) fb.id = json.id;
    return fb;
  }
}

// ── In-memory feedback store ──────────────────────────────────────────────────

/** @type {Feedback[]} */
const store = [];

const feedbackStore = {
  /**
   * Persists a Feedback instance.
   * @param {Feedback} feedback
   */
  add(feedback) {
    if (!(feedback instanceof Feedback)) {
      throw new TypeError('Expected a Feedback instance');
    }
    store.push(feedback);
  },

  /**
   * Returns all stored feedback entries as plain objects.
   * @returns {object[]}
   */
  getAll() {
    return store.map((fb) => fb.toJSON());
  },

  /**
   * Returns all feedback entries for a specific message.
   * @param {string} messageId
   * @returns {object[]}
   */
  getByMessageId(messageId) {
    return store.filter((fb) => fb.messageId === messageId).map((fb) => fb.toJSON());
  },
};

module.exports = { Feedback, feedbackStore };
