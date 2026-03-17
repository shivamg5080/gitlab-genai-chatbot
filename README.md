# GitLab GenAI Chatbot

> A production-ready Retrieval-Augmented Generation (RAG) chatbot that answers questions about GitLab using documentation scraped from the GitLab handbook and docs sites, powered by Google Gemini.

![Demo](docs/assets/demo-placeholder.png)

---

## Features

- 🔍 **RAG pipeline** — answers are grounded in real GitLab documentation, not hallucinated
- 📎 **Source attribution** — every response includes clickable source links with similarity scores
- 🛡️ **Guardrails** — keyword filter + confidence thresholding rejects off-topic and low-confidence queries
- 💬 **Multi-turn conversations** — maintains conversation history for contextual follow-up questions
- 👍 **Feedback collection** — thumbs-up/down rating on every response
- ⚡ **Response caching** — identical queries are served from an in-memory cache (no repeat API calls)
- 🚀 **Production-ready** — rate limiting, input validation, helmet security headers, graceful shutdown

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, Tailwind CSS, Vite |
| **Backend** | Node.js 18+, Express 4 |
| **LLM / Embeddings** | Google Gemini (`gemini-1.5-flash` + `text-embedding-004`) |
| **Vector Store** | FAISS (in-process, via `faiss-node`) |
| **Caching** | NodeCache (in-memory, TTL-based) |
| **Scraping** | Axios + Cheerio |
| **Logging** | Winston |
| **Security** | Helmet, express-rate-limit, express-validator |

---

## Quick Start

### Prerequisites

- Node.js ≥ 18
- A [Google Gemini API key](https://aistudio.google.com/) (free tier available)

### 1. Clone the repository

```bash
git clone https://github.com/your-org/gitlab-genai-chatbot.git
cd gitlab-genai-chatbot
```

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=your_key_here
npm install
```

### 3. Run the data ingestion pipeline

```bash
cd ../data-ingestion
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=your_key_here
npm install
npm run ingest
# This scrapes GitLab docs, generates embeddings, and builds the FAISS index.
# Takes ~5–10 minutes depending on your network and API quota.
```

### 4. Start the backend

```bash
cd ../backend
npm run dev
# API available at http://localhost:5000
# Health check: http://localhost:5000/api/health
```

### 5. Start the frontend

```bash
cd ../frontend
npm install
npm run dev
# App available at http://localhost:3000
```

---

## Environment Configuration

### Backend (`backend/.env`)

```env
GEMINI_API_KEY=AIza...          # Required — your Gemini API key
PORT=5000                        # Optional — default 5000
NODE_ENV=development             # Optional — development | production
FRONTEND_URL=http://localhost:3000  # Optional — CORS allowed origin
CACHE_TTL=3600                   # Optional — query cache TTL in seconds
RATE_LIMIT_MAX_REQUESTS=100      # Optional — requests per 15-min window
VECTOR_STORE_PATH=./vectors/faiss.index    # Optional
DOCUMENTS_PATH=./vectors/documents.json   # Optional
```

### Frontend (`frontend/.env`)

```env
VITE_API_URL=http://localhost:5000   # Backend API base URL
```

### Data Ingestion (`data-ingestion/.env`)

```env
GEMINI_API_KEY=AIza...          # Required — same key as backend
VECTOR_STORE_PATH=../backend/vectors/faiss.index
DOCUMENTS_PATH=../backend/vectors/documents.json
```

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/chat` | Send a query, receive a RAG-grounded answer |
| `GET` | `/api/health` | Health check + vector store status |
| `POST` | `/api/chat/feedback` | Submit thumbs-up/down feedback |

See [docs/API_DOCS.md](docs/API_DOCS.md) for full request/response schemas and examples.

---

## Project Structure

```
gitlab-genai-chatbot/
│
├── backend/                        # Express API server
│   ├── src/
│   │   ├── controllers/            # Request handlers
│   │   ├── middleware/             # Validation, logging, error handling
│   │   ├── models/                 # Message & Feedback models
│   │   ├── routes/                 # Express route definitions
│   │   ├── services/               # RAG, embedding, vector store, LLM
│   │   └── utils/                  # Config, constants, helpers
│   ├── vectors/                    # FAISS index + documents manifest
│   ├── tests/
│   ├── server.js
│   └── package.json
│
├── frontend/                       # React SPA
│   ├── src/
│   │   ├── api/                    # Axios API client
│   │   ├── components/             # UI components
│   │   └── App.jsx
│   └── package.json
│
├── data-ingestion/                 # Offline data pipeline
│   ├── src/
│   │   ├── index.js                # Pipeline orchestrator
│   │   ├── scraper.js              # Web scraper
│   │   ├── textProcessor.js        # Text cleaner + chunker
│   │   ├── embeddingGenerator.js   # Gemini embedding client
│   │   └── vectorStore.js          # FAISS index builder
│   ├── data/
│   │   ├── raw/                    # Scraped JSON files (git-ignored)
│   │   └── processed/              # Chunked documents (git-ignored)
│   └── package.json
│
└── docs/                           # Documentation
    ├── ARCHITECTURE.md
    ├── API_DOCS.md
    ├── DESIGN_DECISIONS.md
    ├── DATA_PIPELINE.md
    └── DEPLOYMENT.md
```

---

## Documentation

| Document | Description |
|----------|-------------|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, component descriptions, data flow diagrams |
| [docs/API_DOCS.md](docs/API_DOCS.md) | Full API reference with request/response schemas |
| [docs/DESIGN_DECISIONS.md](docs/DESIGN_DECISIONS.md) | Why each technology was chosen |
| [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md) | How the data ingestion pipeline works |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Deploy to Render (backend) and Vercel (frontend) |

---

## Running Tests

```bash
cd backend
npm test
```

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/your-feature`
3. Make your changes and add tests where appropriate
4. Run the test suite: `npm test` (in `backend/`)
5. Submit a pull request

Please follow the existing code style (ESLint, single quotes, `'use strict'`).

---

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.