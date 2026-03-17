'use strict';

// Set env vars BEFORE any module is imported so config.js and controllers
// read the correct values during the test run.
process.env.NODE_ENV = 'test';
process.env.GEMINI_API_KEY = 'test-api-key-for-unit-tests';

const request = require('supertest');

// ── Mock the RAG service before loading the app ───────────────────────────────
jest.mock('../src/services/ragService', () => ({
  processQuery: jest.fn().mockResolvedValue({
    answer: 'GitLab is a DevOps platform.',
    sources: [{ url: 'https://docs.gitlab.com', title: 'GitLab Docs', snippet: '...', score: 0.9 }],
    confidence: 0.9,
    followUpQuestions: ['What is CI/CD?', 'How to create a pipeline?', 'What are GitLab runners?'],
    conversationId: 'test-conversation-id',
  }),
  isQueryRelevant: jest.fn().mockReturnValue(true),
}));

// ── Mock vectorStore to avoid file-system access during tests ─────────────────
jest.mock('../src/services/vectorStore', () => ({
  initialize: jest.fn(),
  loadDocuments: jest.fn(),
  saveDocuments: jest.fn(),
  addDocuments: jest.fn(),
  search: jest.fn().mockReturnValue([]),
  getDocumentCount: jest.fn().mockReturnValue(150),
}));

const app = require('../src/index');

// ── Health endpoint ───────────────────────────────────────────────────────────

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
    });
    expect(res.body).toHaveProperty('timestamp');
    expect(res.body).toHaveProperty('version');
    expect(res.body).toHaveProperty('environment');
  });

  it('returns 200 for detailed health check', async () => {
    const res = await request(app).get('/api/health/detailed');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('services');
    expect(res.body).toHaveProperty('uptimeSeconds');
    expect(res.body.services).toHaveProperty('vectorStore');
  });
});

// ── Chat endpoint – validation ────────────────────────────────────────────────

describe('POST /api/chat - validation', () => {
  it('returns 400 when query is missing', async () => {
    const res = await request(app).post('/api/chat').send({});
    expect(res.statusCode).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toHaveProperty('details');
  });

  it('returns 400 when query is empty string', async () => {
    const res = await request(app).post('/api/chat').send({ query: '' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error.message).toBe('Validation failed');
  });

  it('returns 400 when query exceeds 1000 characters', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ query: 'a'.repeat(1001) });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 when conversationHistory is not an array', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ query: 'What is GitLab?', conversationHistory: 'not an array' });
    expect(res.statusCode).toBe(400);
  });
});

// ── Chat endpoint – success ───────────────────────────────────────────────────

describe('POST /api/chat - success', () => {
  it('returns 200 with expected response structure', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ query: 'What is GitLab?' });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('answer');
    expect(res.body.data).toHaveProperty('sources');
    expect(res.body.data).toHaveProperty('confidence');
    expect(res.body.data).toHaveProperty('followUpQuestions');
    expect(res.body.data).toHaveProperty('conversationId');
    expect(Array.isArray(res.body.data.followUpQuestions)).toBe(true);
  });

  it('accepts an optional conversationHistory array', async () => {
    const history = [
      { role: 'user', content: 'Tell me about GitLab CI' },
      { role: 'assistant', content: 'GitLab CI is a continuous integration tool.' },
    ];
    const res = await request(app)
      .post('/api/chat')
      .send({ query: 'How do I create a pipeline?', conversationHistory: history });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

// ── Feedback endpoint – validation ───────────────────────────────────────────

describe('POST /api/chat/feedback - validation', () => {
  it('returns 400 when messageId is missing', async () => {
    const res = await request(app)
      .post('/api/chat/feedback')
      .send({ rating: 'up' });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 when rating is invalid', async () => {
    const res = await request(app)
      .post('/api/chat/feedback')
      .send({ messageId: 'abc-123', rating: 'neutral' });
    expect(res.statusCode).toBe(400);
  });
});

// ── Feedback endpoint – success ───────────────────────────────────────────────

describe('POST /api/chat/feedback - success', () => {
  it('returns 200 with feedbackId on valid input', async () => {
    const res = await request(app)
      .post('/api/chat/feedback')
      .send({ messageId: 'msg-001', rating: 'up', comment: 'Very helpful!' });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('feedbackId');
    expect(res.body.data).toHaveProperty('message');
  });

  it('works without an optional comment', async () => {
    const res = await request(app)
      .post('/api/chat/feedback')
      .send({ messageId: 'msg-002', rating: 'down' });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

// ── 404 handler ───────────────────────────────────────────────────────────────

describe('Unknown routes', () => {
  it('returns 404 for unregistered routes', async () => {
    const res = await request(app).get('/api/unknown-route');
    expect(res.statusCode).toBe(404);
  });
});
