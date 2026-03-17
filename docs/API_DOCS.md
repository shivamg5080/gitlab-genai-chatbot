# API Documentation

## Base URL

| Environment | URL |
|-------------|-----|
| Local development | `http://localhost:5000` |
| Production (Render) | `https://your-app.onrender.com` |

All endpoints are prefixed with `/api`.

---

## Authentication

The API itself does not require client authentication. The `GEMINI_API_KEY` is stored as a server-side environment variable and is never exposed to clients.

> **Note:** In a production deployment you may wish to add an `Authorization` header or API-key check at the reverse-proxy / gateway layer to prevent public abuse.

---

## Rate Limiting

| Dimension | Default |
|-----------|---------|
| Window | 15 minutes |
| Max requests per window per IP | 100 |
| Response on breach | `429 Too Many Requests` |

These values are configurable via `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX_REQUESTS` environment variables.

---

## Endpoints

### `POST /api/chat`

Sends a user query through the RAG pipeline and returns an answer grounded in GitLab documentation.

#### Request

```http
POST /api/chat
Content-Type: application/json
```

```json
{
  "query": "How do I set up a GitLab CI/CD pipeline?",
  "conversationHistory": [
    {
      "role": "user",
      "parts": [{ "text": "What is GitLab?" }]
    },
    {
      "role": "model",
      "parts": [{ "text": "GitLab is a DevSecOps platform..." }]
    }
  ]
}
```

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `query` | string | ✅ | 1–1000 chars | The user's question |
| `conversationHistory` | array | ❌ | max 10 turns | Prior conversation turns for multi-turn context |
| `conversationHistory[].role` | string | ✅ | `"user"` or `"model"` | Who sent this message |
| `conversationHistory[].parts` | array | ✅ | — | Message content parts |
| `conversationHistory[].parts[].text` | string | ✅ | — | Text content |

#### Response — 200 OK

```json
{
  "success": true,
  "data": {
    "answer": "To set up a GitLab CI/CD pipeline, create a `.gitlab-ci.yml` file in your repository root. This file defines the pipeline stages, jobs, and scripts that GitLab Runner will execute. A minimal example:\n\n```yaml\nstages:\n  - build\n  - test\n\nbuild-job:\n  stage: build\n  script:\n    - echo \"Building the project\"\n```\n\nOnce committed, GitLab automatically detects the file and triggers a pipeline run.",
    "sources": [
      {
        "url": "https://docs.gitlab.com/ee/ci/",
        "title": "GitLab CI/CD | GitLab",
        "snippet": "GitLab CI/CD is a tool for software development using the continuous methodologies...",
        "score": 0.87
      }
    ],
    "confidence": 0.87,
    "followUpQuestions": [
      "How do I configure GitLab Runner?",
      "What are CI/CD pipeline stages?",
      "How do I cache dependencies in a GitLab pipeline?"
    ],
    "conversationId": "a1b2c3d4e5f6"
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Always `true` on 2xx |
| `data.answer` | string | Markdown-formatted answer from Gemini |
| `data.sources` | array | Retrieved documentation sources |
| `data.sources[].url` | string | Source page URL |
| `data.sources[].title` | string | Page title |
| `data.sources[].snippet` | string | Relevant excerpt (truncated to ~200 chars) |
| `data.sources[].score` | number | Cosine similarity score (0–1) |
| `data.confidence` | number | Mean score of retrieved chunks (0–1) |
| `data.followUpQuestions` | string[] | Suggested follow-up questions |
| `data.conversationId` | string | Unique ID for this exchange |

#### Out-of-scope query — 200 OK

When the query is not GitLab-related or no relevant context is found, the API returns a 200 with a polite refusal message and empty sources:

```json
{
  "success": true,
  "data": {
    "answer": "I'm sorry, but that question doesn't appear to be related to GitLab...",
    "sources": [],
    "confidence": 0,
    "followUpQuestions": [
      "How do I set up a GitLab CI/CD pipeline?",
      "What is GitLab's approach to DevSecOps?",
      "How do I configure GitLab merge request approvals?"
    ],
    "conversationId": "z9y8x7w6v5u4"
  }
}
```

#### Sample curl

```bash
curl -s -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"query": "What is GitLab Flow?"}' | jq .
```

---

### `GET /api/health`

Health check endpoint for load balancers, uptime monitors, and deployment pipelines.

#### Request

```http
GET /api/health
```

#### Response — 200 OK

```json
{
  "status": "ok",
  "timestamp": "2024-01-15T12:34:56.789Z",
  "uptime": 3600.12,
  "environment": "production",
  "vectorStore": {
    "loaded": true,
    "documentCount": 342
  }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `status` | string | `"ok"` when healthy |
| `timestamp` | string | ISO 8601 server time |
| `uptime` | number | Process uptime in seconds |
| `environment` | string | `NODE_ENV` value |
| `vectorStore.loaded` | boolean | Whether the FAISS index loaded successfully |
| `vectorStore.documentCount` | number | Number of documents in the index |

#### Sample curl

```bash
curl http://localhost:5000/api/health
```

---

### `POST /api/chat/feedback`

Submits a thumbs-up / thumbs-down rating (and optional comment) for a chatbot response.

#### Request

```http
POST /api/chat/feedback
Content-Type: application/json
```

```json
{
  "messageId": "a1b2c3d4e5f6",
  "rating": "up",
  "comment": "Very clear explanation, thank you!"
}
```

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `messageId` | string | ✅ | 1–100 chars | The `conversationId` from the chat response |
| `rating` | string | ✅ | `"up"` or `"down"` | Thumbs-up or thumbs-down |
| `comment` | string | ❌ | max 500 chars | Optional free-text comment |

#### Response — 200 OK

```json
{
  "success": true,
  "data": {
    "message": "Feedback received. Thank you!",
    "feedbackId": "fb_9x8y7z6w"
  }
}
```

#### Sample curl

```bash
curl -s -X POST http://localhost:5000/api/chat/feedback \
  -H "Content-Type: application/json" \
  -d '{"messageId": "a1b2c3d4e5f6", "rating": "up"}' | jq .
```

---

## Error Responses

All errors follow a consistent envelope:

```json
{
  "success": false,
  "error": {
    "message": "Human-readable error description",
    "code": "OPTIONAL_ERROR_CODE"
  }
}
```

### Status codes

| Code | Meaning | Common cause |
|------|---------|-------------|
| 400 | Bad Request | Missing/invalid fields in request body |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Gemini API failure, FAISS error |
| 503 | Service Unavailable | Vector store not loaded |

### Validation error (400)

```json
{
  "success": false,
  "error": {
    "message": "Validation failed",
    "details": [
      {
        "field": "query",
        "message": "Query must be between 1 and 1000 characters"
      }
    ]
  }
}
```

### Rate limit error (429)

```json
{
  "success": false,
  "error": {
    "message": "Too many requests. Please wait before sending another message."
  }
}
```

---

## Caching Behaviour

Identical queries (same `query` string, no `conversationHistory`) are cached in-memory for `CACHE_TTL` seconds (default: 3600 s / 1 hour).

Cached responses are served immediately without calling Gemini, reducing latency and API costs. The cache is per-process and is cleared on server restart.

Multi-turn queries (with `conversationHistory`) are **never** cached because they depend on prior context.
