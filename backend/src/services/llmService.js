'use strict';

const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../utils/config');
const { logger } = require('../middleware/logger');
const { GENERATION_MODEL, MAX_HISTORY_LENGTH } = require('../utils/constants');

const genAI = new GoogleGenerativeAI(config.geminiApiKey);

/**
 * Builds a system prompt that constrains the model to only use provided context.
 * @param {string} context - Retrieved document chunks
 * @returns {string}
 */
function buildSystemPrompt(context) {
  return `You are a helpful assistant specialised in GitLab documentation.
Answer the user's question using ONLY the information provided in the context below.
If the answer is not present in the context, say: "I don't have enough information about that in the GitLab documentation I have access to. Please visit https://docs.gitlab.com for more details."

Do not make up information. Be concise, accurate, and helpful.
Format your response using markdown when appropriate (lists, code blocks, etc.).

Context:
${context}`;
}

/**
 * Formats conversation history into the structure expected by the Gemini API.
 * Only the most recent MAX_HISTORY_LENGTH turns are kept.
 * @param {Array<{role: string, content: string}>} history
 * @returns {Array<{role: string, parts: Array<{text: string}>}>}
 */
function formatHistory(history) {
  if (!Array.isArray(history)) return [];
  const recent = history.slice(-MAX_HISTORY_LENGTH);
  return recent.map((turn) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: turn.content }],
  }));
}

/**
 * Generates an answer from the Gemini LLM given a query, context, and
 * optional conversation history.
 *
 * @param {string} query
 * @param {string} context  - Formatted retrieved document chunks
 * @param {Array}  [conversationHistory]
 * @returns {Promise<string>}
 */
async function generateAnswer(query, context, conversationHistory = []) {
  try {
    const model = genAI.getGenerativeModel({ model: GENERATION_MODEL });
    const systemPrompt = buildSystemPrompt(context);

    const chat = model.startChat({
      history: formatHistory(conversationHistory),
      systemInstruction: systemPrompt,
      generationConfig: {
        maxOutputTokens: 1024,
        temperature: 0.2,
        topP: 0.8,
        topK: 40,
      },
    });

    const result = await chat.sendMessage(query);
    const response = await result.response;
    return response.text();
  } catch (err) {
    logger.error('LLM generateAnswer failed', { message: err.message });
    throw new Error(`Failed to generate answer: ${err.message}`);
  }
}

/**
 * Generates 3 follow-up questions relevant to the original query and answer.
 *
 * @param {string} query
 * @param {string} answer
 * @returns {Promise<string[]>}
 */
async function generateFollowUpQuestions(query, answer) {
  try {
    const model = genAI.getGenerativeModel({ model: GENERATION_MODEL });

    const prompt = `Based on the following question and answer about GitLab, generate exactly 3 concise follow-up questions a user might ask next.
Return ONLY a JSON array of 3 strings, nothing else.

Question: ${query}
Answer: ${answer}

Example output: ["What is X?", "How do I configure Y?", "Where can I find Z?"]`;

    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();

    // Extract the JSON array from the response, handling potential markdown fences
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const questions = JSON.parse(jsonMatch[0]);
    return Array.isArray(questions) ? questions.slice(0, 3) : [];
  } catch (err) {
    logger.warn('generateFollowUpQuestions failed', { message: err.message });
    return [];
  }
}

module.exports = { generateAnswer, generateFollowUpQuestions };
