'use strict';

const { generateId, formatTimestamp } = require('../utils/helpers');

/** Valid role values for a chat message. */
const VALID_ROLES = ['user', 'assistant', 'system'];

/**
 * Represents a single chat message with optional metadata.
 */
class Message {
  /**
   * @param {string} role        - 'user' | 'assistant' | 'system'
   * @param {string} content     - Message text
   * @param {string} [timestamp] - ISO string; defaults to now
   * @param {Array}  [sources]   - Retrieved source documents
   * @param {number} [confidence]- Confidence score (0–1)
   */
  constructor(role, content, timestamp, sources = [], confidence = null) {
    if (!VALID_ROLES.includes(role)) {
      throw new Error(`Invalid role "${role}". Must be one of: ${VALID_ROLES.join(', ')}`);
    }
    if (!content || typeof content !== 'string' || content.trim() === '') {
      throw new Error('Message content must be a non-empty string');
    }

    this.id = generateId();
    this.role = role;
    this.content = content.trim();
    this.timestamp = timestamp || formatTimestamp();
    this.sources = Array.isArray(sources) ? sources : [];
    this.confidence = confidence !== null ? Number(confidence) : null;
  }

  /** Serialises the message to a plain object. */
  toJSON() {
    return {
      id: this.id,
      role: this.role,
      content: this.content,
      timestamp: this.timestamp,
      sources: this.sources,
      confidence: this.confidence,
    };
  }

  /**
   * Deserialises a plain object back into a Message instance.
   * @param {object} json
   * @returns {Message}
   */
  static fromJSON(json) {
    const msg = new Message(
      json.role,
      json.content,
      json.timestamp,
      json.sources,
      json.confidence
    );
    if (json.id) msg.id = json.id;
    return msg;
  }
}

module.exports = Message;
