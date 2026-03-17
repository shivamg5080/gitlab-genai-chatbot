# Architecture

## System Overview

The GitLab GenAI Chatbot is a **Retrieval-Augmented Generation (RAG)** system that answers questions about GitLab by grounding every response in real documentation. It consists of three independent services that work together:

```
┌─────────────────────────────────────────────────────────────────────┐
│                        GitLab GenAI Chatbot                         │
│                                                                     │
│  ┌──────────────┐      ┌──────────────────┐      ┌──────────────┐  │
│  │   Frontend   │      │     Backend      │      │    Data      │  │
│  │   (React)    │◄────►│  (Node/Express)  │◄────►│  Ingestion   │  │
│  │  Port 3000   │      │   Port 5000      │      │  (offline)   │  │
│  └──────────────┘      └──────────────────┘      └──────────────┘  │
│                                  │                        │         │
│                                  ▼                        ▼         │
│                         ┌────────────────┐      ┌──────────────┐   │
│                         │  FAISS Vector  │      │   GitLab     │   │
│                         │    Index +     │      │    Pages     │   │
│                         │  documents.json│      │  (scraper)   │   │
│                         └────────────────┘      └──────────────┘   │
│                                  │                                  │
│                                  ▼                                  │
│                         ┌────────────────┐                         │
│                         │  Google Gemini │                         │
│                         │     API        │                         │
│                         │ (embeddings +  │                         │
│                         │  generation)   │                         │
│                         └────────────────┘                         │
└─────────────────────────────────────────────────────────────────────┘
```

---

## RAG Pipeline — Data Flow

```
┌──────────┐    ┌────────────┐    ┌───────────────┐    ┌───────────┐
│  User    │    │  Frontend  │    │   Backend      │    │  Gemini   │
│  Query   │───►│  (React)   │───►│  RAG Service   │───►│    API    │
│          │    │            │    │                │    │           │
│          │    │  Renders   │◄───│  1. Sanitise   │    │  Embed    │
│          │    │  answer +  │    │  2. Guardrail  │    │  query    │
│          │    │  sources   │    │  3. Embed ─────────►│           │
│          │    │            │    │  4. FAISS      │◄───│  vector   │
│          │    │            │    │     search     │    │           │
│          │    │            │    │  5. Format     │    │  Generate │
│          │    │            │    │     context    │    │  answer   │
│          │    │            │    │  6. Generate ──────►│           │
│          │    │            │    │  7. Cache  ◄───────-│  LLM      │
└──────────┘    └────────────┘    └───────────────┘    └───────────┘
```

---

## Component Descriptions

### Frontend (`frontend/`)

| File | Responsibility |
|------|---------------|
| `src/App.jsx` | Root component, state management for conversation history |
| `src/components/ChatWindow.jsx` | Message list, scroll behaviour |
| `src/components/ChatInput.jsx` | Text input, submit handling |
| `src/components/MessageBubble.jsx` | Individual message rendering with markdown support |
| `src/components/SourceCard.jsx` | Displays retrieved source URLs and snippets |
| `src/api/chatApi.js` | Axios wrapper for backend API calls |

**Technology**: React 18 · Tailwind CSS · Vite

---

### Backend (`backend/`)

| File | Responsibility |
|------|---------------|
| `server.js` | HTTP server, graceful shutdown, signal handling |
| `src/index.js` | Express app factory, middleware registration, route mounting |
| `src/routes/chatRoutes.js` | POST `/api/chat`, POST `/api/chat/feedback` |
| `src/routes/healthRoutes.js` | GET `/api/health` |
| `src/services/ragService.js` | Full RAG pipeline: guardrail → embed → search → generate |
| `src/services/embeddingService.js` | Gemini `text-embedding-004` client |
| `src/services/vectorStore.js` | FAISS index loader, cosine-similarity search |
| `src/services/llmService.js` | Gemini `gemini-1.5-flash` generation + follow-ups |
| `src/middleware/validation.js` | express-validator rules for chat and feedback |
| `src/middleware/errorHandler.js` | Centralised error formatting |
| `src/utils/config.js` | Single source of truth for all env-based config |
| `src/utils/constants.js` | Chunk size, top-K, confidence threshold, model names |
| `src/utils/helpers.js` | ID generation, sanitisation, confidence scoring |

**Technology**: Node.js 18+ · Express 4 · FAISS-Node · NodeCache · Helmet · Winston

---

### Data Ingestion (`data-ingestion/`)

| File | Responsibility |
|------|---------------|
| `src/scraper.js` | Fetches GitLab pages with axios; strips HTML with cheerio |
| `src/textProcessor.js` | Cleans and chunks raw text into 400-word overlapping segments |
| `src/embeddingGenerator.js` | Calls Gemini `text-embedding-004` in batches of 10 |
| `src/vectorStore.js` | Builds FAISS flat-L2 index, copies artefacts to `backend/vectors/` |
| `src/index.js` | Orchestrates the four stages; supports `--skip-*` flags |

**Technology**: Node.js 18+ · Axios · Cheerio · FAISS-Node · Google Generative AI SDK

---

## Technology Choices

| Layer | Choice | Why |
|-------|--------|-----|
| LLM / Embeddings | Google Gemini | Free tier available; `gemini-1.5-flash` is fast; `text-embedding-004` produces high-quality 768-dim vectors |
| Vector DB | FAISS (in-process) | Zero operational overhead; fits the document scale; no external service dependency |
| Backend | Node.js + Express | Same language as frontend; team familiarity; rich ecosystem; non-blocking I/O suits LLM latency |
| Frontend | React + Tailwind | Widely known; rapid component development; utility-first CSS prevents style conflicts |
| Caching | NodeCache (in-memory) | Eliminates repeat Gemini API calls for identical queries; TTL-based expiry |

---

## Security Architecture

```
┌──────────────────────────────────────────────┐
│              Defence Layers                   │
│                                              │
│  1. Helmet.js       – HTTP security headers  │
│  2. CORS            – frontend origin only   │
│  3. Rate Limiter    – 100 req / 15 min       │
│  4. express-validator – input sanitisation   │
│  5. Keyword guardrail – GitLab-only queries  │
│  6. API key server-side only (never exposed) │
└──────────────────────────────────────────────┘
```

- **GEMINI_API_KEY** is kept exclusively on the server — it is never sent to the browser.
- All user inputs are validated and sanitised before they reach the RAG pipeline.
- The keyword guardrail rejects off-topic queries before any API call is made, limiting prompt-injection surface area.
- Confidence thresholding (`CONFIDENCE_THRESHOLD = 0.3`) prevents hallucination-prone low-quality retrievals from reaching the LLM.

---

## Deployment Architecture

```
               Internet
                  │
       ┌──────────┴──────────┐
       │                     │
  ┌────▼────┐          ┌─────▼─────┐
  │ Vercel  │          │  Render   │
  │ (React) │◄────────►│ (Express) │
  └─────────┘  HTTPS   └─────┬─────┘
                              │ HTTPS
                       ┌──────▼──────┐
                       │ Google APIs │
                       │  (Gemini)   │
                       └─────────────┘
```

The FAISS index is bundled with the backend deployment (committed to `backend/vectors/` or mounted as a volume). There is no separate vector database service to manage.
