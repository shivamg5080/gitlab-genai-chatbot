# GitLab GenAI Chatbot — Backend

A production-ready RAG (Retrieval-Augmented Generation) API server that answers questions about GitLab using the Gemini LLM and a FAISS vector store.

---

## Overview

```
User query
    │
    ▼
Express API  ──►  Validation middleware
    │
    ▼
RAG Service
    ├── Embedding Service  (Gemini text-embedding-004)
    ├── Vector Store       (FAISS / in-memory fallback)
    └── LLM Service        (Gemini 1.5 Flash)
    │
    ▼
JSON response  { answer, sources, confidence, followUpQuestions, conversationId }
```

---

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 18.0.0 |
| npm | ≥ 9.0.0 |
| Google Gemini API key | — |

---

## Installation

```bash
cd backend
npm install
```

> **Note:** `faiss-node` requires a C++ build toolchain.  
> If it cannot be compiled the server automatically falls back to an in-memory cosine-similarity search with no loss of functionality.

---

## Environment Setup

```bash
cp .env.example .env
```

Edit `.env` and set at minimum:

```dotenv
GEMINI_API_KEY=<your key from https://aistudio.google.com>
```

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `5000` | HTTP port |
| `NODE_ENV` | `development` | Environment (`development` \| `production` \| `test`) |
| `GEMINI_API_KEY` | — | **Required.** Google Gemini API key |
| `FRONTEND_URL` | `http://localhost:3000` | CORS allowed origin |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate-limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | `100` | Max requests per window per IP |
| `CACHE_TTL` | `3600` | Query cache TTL (seconds) |
| `VECTOR_STORE_PATH` | `./vectors/faiss.index` | FAISS index file path |
| `DOCUMENTS_PATH` | `./vectors/documents.json` | Persisted documents path |

---

## Running Locally

### Development (auto-reload)

```bash
npm run dev
```

### Production

```bash
npm start
```

The server starts on `http://localhost:5000` (or `$PORT`).

---

## Running Tests

```bash
npm test
```

To generate a coverage report:

```bash
npm test -- --coverage
```

---

## API Endpoints

### `GET /api/health`

Lightweight liveness probe.

**Response 200**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T12:00:00.000Z",
  "version": "1.0.0",
  "environment": "production"
}
```

---

### `GET /api/health/detailed`

Readiness probe with service diagnostics.

**Response 200**
```json
{
  "status": "ok",
  "uptimeSeconds": 3600,
  "services": {
    "vectorStore": { "status": "ok", "documentCount": 1200, "indexed": true },
    "llm":         { "status": "ok", "configured": true }
  },
  "memory": { "heapUsedMb": 128, "heapTotalMb": 256 }
}
```

---

### `POST /api/chat`

Query the GitLab documentation chatbot.

**Request body**
```json
{
  "query": "How do I configure a GitLab CI/CD pipeline?",
  "conversationHistory": [
    { "role": "user",      "content": "What is GitLab?" },
    { "role": "assistant", "content": "GitLab is a DevOps platform…" }
  ]
}
```

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `query` | string | ✅ | 1–1000 characters |
| `conversationHistory` | array | ❌ | Array of `{role, content}` objects |

**Response 200**
```json
{
  "success": true,
  "data": {
    "answer": "To configure a pipeline, create a `.gitlab-ci.yml` file…",
    "sources": [
      {
        "url": "https://docs.gitlab.com/ee/ci/",
        "title": "GitLab CI/CD",
        "snippet": "GitLab CI/CD is a tool for…",
        "score": 0.92
      }
    ],
    "confidence": 0.87,
    "followUpQuestions": [
      "How do I add a GitLab Runner?",
      "What are CI/CD variables?",
      "How do I cache dependencies?"
    ],
    "conversationId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

**Error 400** — Validation failure
```json
{
  "error": {
    "message": "Validation failed",
    "details": [{ "field": "query", "message": "query is required" }]
  }
}
```

---

### `POST /api/chat/feedback`

Submit thumbs-up / thumbs-down feedback for an assistant message.

**Request body**
```json
{
  "messageId": "550e8400-e29b-41d4-a716-446655440000",
  "rating": "up",
  "comment": "Very clear explanation, thanks!"
}
```

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `messageId` | string | ✅ | Non-empty |
| `rating` | string | ✅ | `"up"` or `"down"` |
| `comment` | string | ❌ | Max 500 characters |

**Response 200**
```json
{
  "success": true,
  "data": {
    "message": "Feedback received. Thank you!",
    "feedbackId": "7c9e6679-7425-40de-944b-e07fc1f90ae7"
  }
}
```

---

## Data Ingestion

To populate the vector store you need to scrape GitLab docs, chunk the text, generate embeddings, and persist the FAISS index.

A minimal ingestion script (`scripts/ingest.js`) would:

1. Fetch pages from `GITLAB_URLS` (see `src/utils/constants.js`)
2. Parse HTML with **cheerio** and extract text
3. Split text into `CHUNK_SIZE`-character chunks with `CHUNK_OVERLAP` overlap
4. Call `embeddingService.generateBatchEmbeddings()` 
5. Call `vectorStore.addDocuments()` with content + embedding + metadata
6. Call `vectorStore.saveDocuments()` to persist

Example skeleton:

```js
require('dotenv').config();
const cheerio = require('cheerio');
const axios = require('axios');
const { generateBatchEmbeddings } = require('./src/services/embeddingService');
const vectorStore = require('./src/services/vectorStore');
const { GITLAB_URLS, CHUNK_SIZE, CHUNK_OVERLAP } = require('./src/utils/constants');

async function ingest() {
  vectorStore.initialize();
  for (const url of GITLAB_URLS) {
    const { data } = await axios.get(url);
    const $ = cheerio.load(data);
    const text = $('body').text().replace(/\s+/g, ' ').trim();
    // chunk text...
    const chunks = [];  // implement chunking
    const embeddings = await generateBatchEmbeddings(chunks.map(c => c.content));
    vectorStore.addDocuments(chunks.map((c, i) => ({ ...c, embedding: embeddings[i] })));
  }
  vectorStore.saveDocuments();
}

ingest().catch(console.error);
```

---

## Project Structure

```
backend/
├── server.js                    # Entry point
├── package.json
├── jest.config.json
├── .env.example
├── src/
│   ├── index.js                 # Express app setup
│   ├── controllers/
│   │   ├── chatController.js
│   │   └── healthController.js
│   ├── middleware/
│   │   ├── errorHandler.js
│   │   ├── logger.js
│   │   └── validation.js
│   ├── models/
│   │   ├── Message.js
│   │   └── Feedback.js
│   ├── routes/
│   │   ├── chatRoutes.js
│   │   └── healthRoutes.js
│   ├── services/
│   │   ├── embeddingService.js  # Gemini embeddings
│   │   ├── llmService.js        # Gemini generation
│   │   ├── ragService.js        # RAG pipeline orchestration
│   │   └── vectorStore.js       # FAISS + cosine fallback
│   └── utils/
│       ├── config.js
│       ├── constants.js
│       └── helpers.js
├── tests/
│   └── chat.test.js
└── vectors/                     # Generated at runtime
    ├── faiss.index
    └── documents.json
```

---

## Deployment

### Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 5000
CMD ["node", "server.js"]
```

```bash
docker build -t gitlab-chatbot-backend .
docker run -p 5000:5000 --env-file .env gitlab-chatbot-backend
```

### Environment Variables in Production

- Set `NODE_ENV=production`
- Set `GEMINI_API_KEY` via a secrets manager (never commit to source control)
- Mount the `vectors/` directory as a persistent volume so the index survives restarts

### Health-check integration

```yaml
# docker-compose.yml
healthcheck:
  test: ["CMD", "curl", "-f", "http://localhost:5000/api/health"]
  interval: 30s
  timeout: 5s
  retries: 3
```
