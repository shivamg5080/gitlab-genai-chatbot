# Data Pipeline

This document describes the end-to-end data ingestion pipeline used to build the knowledge base for the GitLab GenAI Chatbot.

## Pipeline Overview

```
GitLab Pages (HTML)
        │
        ▼  scraper.js
   data/raw/*.json          ← raw scraped documents
        │
        ▼  textProcessor.js
data/processed/*.json       ← cleaned, chunked text
        │
        ▼  embeddingGenerator.js
  data/embeddings.json      ← chunk + vector pairs
        │
        ▼  vectorStore.js
backend/vectors/faiss.index ← FAISS binary index
backend/vectors/documents.json ← metadata manifest
```

---

## Stage 1: Web Scraping (`scraper.js`)

### Scraping strategy

The scraper fetches a curated set of GitLab documentation and handbook URLs defined in `GITLAB_URLS`. Pages are requested sequentially with a **2-second polite delay** between requests to avoid overloading servers and to respect `robots.txt` spirit.

Each page is fetched with a **15-second timeout** and a descriptive `User-Agent` header. If a page fails (network error, timeout, non-200 status), the scraper logs the error and continues with the next URL — a single failure never aborts the run.

### HTML cleaning approach

Cheerio (a server-side jQuery implementation) is used to parse the raw HTML DOM. Before extracting text, the following elements are removed:

- `<script>` — JavaScript (noise)
- `<style>` — CSS definitions (noise)
- `<nav>` — Navigation menus (repeated structure, no content value)
- `<footer>` — Footer links (noise)
- `<header>` — Site headers (noise)
- `<noscript>` — Fallback content (noise)
- `<iframe>` — Embedded frames (noise)
- `.navigation`, `.sidebar` — Common layout classes (noise)

After pruning, text is extracted in semantic order:

1. **Headings** (`h1`–`h6`) — capture section structure
2. **Paragraphs** (`<p>`) — main body content; short fragments (<20 chars) are dropped
3. **List items** (`<li>`) — bulleted content; very short items (<10 chars) are dropped

Each list item is prefixed with `•` to preserve list semantics in the plain text.

### Output format

Each scraped document is saved as a JSON file in `data/raw/`:

```json
{
  "url": "https://about.gitlab.com/handbook/values/",
  "title": "GitLab Values | GitLab",
  "content": "GitLab Values\nCollaboration\n• Everyone can contribute...",
  "scrapedAt": "2024-01-15T10:23:45.123Z"
}
```

Pages that produce fewer than 100 characters of content after extraction are skipped.

---

## Stage 2: Text Processing (`textProcessor.js`)

### Cleaning

The `cleanText()` function normalises raw scraped text:

1. Removes zero-width and invisible Unicode characters (`\u200B`, `\uFEFF`, etc.)
2. Collapses 3+ consecutive newlines to a double newline
3. Replaces tabs with spaces
4. Collapses multiple spaces to a single space
5. Trims each line individually
6. Filters out empty lines

### Chunking algorithm

```
Input text (N words)
        │
        ▼
Split into words
        │
        ▼
Sliding window: start = 0
  chunk = words[start : start + CHUNK_SIZE]
  start += CHUNK_SIZE - OVERLAP
        │
        ▼
Repeat until start ≥ N
```

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| `CHUNK_SIZE` | 400 words | ~530 tokens; fits in embedding context window |
| `OVERLAP` | 50 words | Preserves context at chunk boundaries |

The word-based sliding window is preferred over character-based splitting because word boundaries are more semantically stable than character counts across different text styles.

Documents that are shorter than `CHUNK_SIZE` words are returned as a single chunk (no splitting).

### Chunk metadata

Every chunk is augmented with provenance metadata:

```json
{
  "id": "a1b2c3d4e5f60001",
  "content": "GitLab's engineering handbook describes...",
  "source_url": "https://about.gitlab.com/handbook/engineering/",
  "source_title": "Engineering | GitLab",
  "chunk_index": 2,
  "word_count": 387
}
```

The `id` is a SHA-1 hash of `source_url + "::" + chunk_index`, truncated to 16 hex characters. This ensures deterministic, collision-resistant IDs that are stable across pipeline re-runs.

---

## Stage 3: Embedding Generation (`embeddingGenerator.js`)

### Model

Embeddings are generated using Google Gemini's **`text-embedding-004`** model, which produces **768-dimensional** dense vectors optimised for semantic text similarity.

### Batch processing

To stay within Gemini's API rate limits, chunks are embedded in **batches of 10** with a **1-second delay** between batches.

Within each batch, all 10 embedding requests are issued concurrently using `Promise.allSettled()`. This means each batch completes in approximately one embedding round-trip time rather than 10×.

### Retry logic

Each individual embedding call has up to **3 retry attempts** with **exponential backoff** (delay = `RETRY_DELAY_MS × attempt`). If all retries fail, the chunk is skipped and logged as a warning. This prevents transient API errors from aborting the entire pipeline.

### Output format

```json
[
  {
    "chunk": {
      "id": "a1b2c3d4e5f60001",
      "content": "GitLab's engineering handbook...",
      "source_url": "https://about.gitlab.com/handbook/engineering/",
      "source_title": "Engineering | GitLab",
      "chunk_index": 2,
      "word_count": 387
    },
    "embedding": [0.023, -0.041, 0.118, ...]
  }
]
```

---

## Stage 4: Vector Store Construction (`vectorStore.js`)

### FAISS index

A **flat L2** (`IndexFlatL2`) index is built from all embedding vectors. Flat L2 performs an exhaustive nearest-neighbour search, which is optimal for the document scale (hundreds to low thousands of vectors). Approximate nearest-neighbour indexes (IVF, HNSW) are only beneficial at millions of vectors.

### JSON fallback

If the `faiss-node` native binary is unavailable on the current platform, the pipeline automatically falls back to saving the vectors as a JSON file. The backend's `vectorStore.js` is designed to load both formats.

### Documents manifest

A parallel `documents.json` file is written containing the text content and metadata for every indexed vector:

```json
[
  {
    "content": "GitLab's engineering handbook...",
    "metadata": {
      "url": "https://about.gitlab.com/handbook/engineering/",
      "title": "Engineering | GitLab",
      "chunkIndex": 2,
      "wordCount": 387
    }
  }
]
```

The index position of each document in this array corresponds 1:1 with the FAISS vector at the same position.

### Backend sync

After building the index, `saveToBackend()` copies both files to `backend/vectors/`:

```
backend/vectors/
├── faiss.index        ← FAISS binary (or faiss.index.json for fallback)
└── documents.json     ← Metadata manifest
```

The backend's `vectorStore.js` reads these files at startup.

---

## Updating / Refreshing the Data

### Full refresh

To re-scrape all pages and rebuild the index from scratch:

```bash
cd data-ingestion
npm run ingest
```

### Partial refresh (skip scraping)

If the raw files already exist and you only want to re-chunk and re-embed:

```bash
node src/index.js --skip-scrape
```

### Incremental updates

The pipeline does not currently support incremental updates (adding only new/changed pages). For a full refresh, the pipeline replaces all files. For incremental updates:

1. Add the new URLs to `GITLAB_URLS` in `scraper.js`
2. Run `npm run scrape` (only new files are written; existing files are overwritten)
3. Run `node src/index.js --skip-scrape` to re-process and re-index everything

### After refreshing

Restart the backend server to load the new index:

```bash
cd ../backend && npm restart
```

Or, in development:

```bash
cd ../backend && npm run dev
```

The server loads `backend/vectors/faiss.index` and `backend/vectors/documents.json` once at startup. A restart is required for changes to take effect.
