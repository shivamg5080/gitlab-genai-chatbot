# Data Ingestion Pipeline

This directory contains the data ingestion pipeline for the GitLab GenAI Chatbot.
It scrapes GitLab documentation pages, processes the text, generates vector embeddings
using Google Gemini, and builds a FAISS index that the backend uses at query time.

## Overview

```
scraper.js → data/raw/          (HTML → structured JSON)
         ↓
textProcessor.js → data/processed/  (clean + chunk text)
         ↓
embeddingGenerator.js → data/embeddings.json  (Gemini text-embedding-004)
         ↓
vectorStore.js → ../backend/vectors/  (FAISS index + documents.json)
```

The full pipeline is orchestrated by `src/index.js`.

---

## Prerequisites

| Requirement | Version |
|-------------|---------|
| Node.js     | ≥ 18    |
| npm         | ≥ 9     |
| Google Gemini API key | [Get one free](https://aistudio.google.com/) |

---

## Environment setup

```bash
# 1. Install dependencies
cd data-ingestion
npm install

# 2. Create your .env file
cp .env.example .env

# 3. Edit .env and set your Gemini API key
#    GEMINI_API_KEY=AIza...
```

---

## Running the pipeline

### Full pipeline (recommended)

```bash
npm run ingest
# or
node src/index.js
```

This runs all four stages: scrape → process → embed → index.

### Step-by-step

```bash
# Step 1: Scrape GitLab pages → data/raw/
npm run scrape

# Step 2: Clean and chunk text → data/processed/
npm run process

# Step 3: Generate embeddings → data/embeddings.json
npm run embed

# Step 4: Build FAISS index → ../backend/vectors/
node src/vectorStore.js
```

### Skip already-completed stages

```bash
# Skip scraping (reuse existing raw data)
node src/index.js --skip-scrape

# Skip scraping AND processing (reuse existing chunks)
node src/index.js --skip-process
```

---

## Directory structure

```
data-ingestion/
├── src/
│   ├── index.js              # Pipeline orchestrator
│   ├── scraper.js            # Web scraper (axios + cheerio)
│   ├── textProcessor.js      # Text cleaner and chunker
│   ├── embeddingGenerator.js # Gemini embedding client
│   └── vectorStore.js        # FAISS index builder
├── data/
│   ├── raw/                  # Raw scraped JSON files (git-ignored)
│   ├── processed/            # Chunked documents (git-ignored)
│   └── embeddings.json       # Flat embedding data (git-ignored)
├── .env.example
├── package.json
└── README.md
```

---

## Scraped sources

The following GitLab pages are scraped by default (see `src/scraper.js`):

- https://about.gitlab.com/handbook/
- https://about.gitlab.com/direction/
- https://about.gitlab.com/handbook/values/
- https://about.gitlab.com/handbook/product/
- https://about.gitlab.com/handbook/engineering/
- https://about.gitlab.com/handbook/people-group/

To add more sources, edit the `GITLAB_URLS` array in `src/scraper.js`.

---

## Refreshing the data

Re-run the full pipeline to refresh the knowledge base:

```bash
npm run ingest
```

Then restart the backend server to load the new index:

```bash
cd ../backend && npm run dev
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `GEMINI_API_KEY is not set` | Add your key to `.env` |
| `No raw JSON files found` | Run `npm run scrape` first |
| `FAISS build failed` | The pipeline falls back to a JSON index automatically |
| Pages return little content | Some GitLab pages require JS rendering; the pipeline skips them and continues |
