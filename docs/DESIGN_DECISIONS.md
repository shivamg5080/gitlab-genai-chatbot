# Design Decisions

This document records the key architectural and implementation decisions made during the development of the GitLab GenAI Chatbot, along with the reasoning behind each choice.

---

## 1. Node.js + Express (not Python Flask/FastAPI)

**Decision:** Use Node.js with Express for the backend.

**Alternatives considered:** Python with Flask, Python with FastAPI

**Reasoning:**

- **Consistent language stack** — The frontend is React (JavaScript). Using Node.js on the backend means a single language across the entire codebase, reducing cognitive overhead and allowing engineers to context-switch between layers easily.
- **Non-blocking I/O** — The backend's primary workload is making external API calls (Gemini) and reading a local file (FAISS). Node.js's event loop is purpose-built for I/O-bound concurrency, making it more efficient than thread-per-request Python servers for this use case.
- **First-class Gemini SDK** — Google publishes `@google/generative-ai` as an official npm package with TypeScript types. The Python SDK is equally capable, but the JS SDK was chosen to stay within the chosen language stack.
- **Ecosystem maturity** — Express is the most battle-tested Node.js framework. Libraries like `helmet`, `express-rate-limit`, and `express-validator` provide production-ready security out of the box with minimal configuration.

**Trade-off:** Python's data science ecosystem (NumPy, scikit-learn) would make custom embedding operations easier. This is mitigated by delegating all ML work to the Gemini API and `faiss-node`.

---

## 2. Google Gemini API (not OpenAI)

**Decision:** Use Gemini `gemini-1.5-flash` for generation and `text-embedding-004` for embeddings.

**Alternatives considered:** OpenAI GPT-4o + `text-embedding-ada-002`, Cohere, Anthropic Claude

**Reasoning:**

- **Generous free tier** — Gemini's API has a free tier that covers development and light production use, making the project runnable without a credit card.
- **Single vendor, two capabilities** — The same `@google/generative-ai` SDK provides both generation and embeddings. Using one vendor simplifies API key management, billing, and failure modes.
- **`gemini-1.5-flash` speed** — Flash is optimised for low-latency generation. For a chatbot, perceived responsiveness matters more than maximum capability.
- **`text-embedding-004` quality** — Produces 768-dimensional embeddings with strong semantic similarity performance, outperforming older `ada-002` on many benchmarks.

**Trade-off:** OpenAI's models have a larger community and more third-party tooling. If requirements change, swapping the generation model requires only editing `GENERATION_MODEL` in `constants.js`.

---

## 3. FAISS (not Pinecone, Weaviate, or pgvector)

**Decision:** Use `faiss-node` (Facebook AI Similarity Search) as an in-process vector store.

**Alternatives considered:** Pinecone (managed), Weaviate (self-hosted), pgvector (Postgres extension), Qdrant

**Reasoning:**

- **Zero operational overhead** — FAISS runs in-process. There is no additional service to deploy, scale, or pay for. The index is a single file (`faiss.index`) bundled with the backend.
- **Appropriate scale** — GitLab handbook pages produce a few hundred to a few thousand chunks. At this scale, an in-process flat-L2 index is as fast as any managed vector database.
- **No network latency on search** — A managed vector DB adds an HTTP round-trip to every query. FAISS searches happen in microseconds in local memory.
- **Cost** — Pinecone's free tier has storage and query limits. FAISS is completely free.

**Trade-off:** FAISS does not support real-time updates or multi-node replication. If the knowledge base grows to millions of documents, or if a multi-instance deployment is needed, migrating to a managed service like Pinecone would be the right next step. The vectorStore abstraction layer in `src/services/vectorStore.js` is designed to make this swap non-breaking.

---

## 4. React + Tailwind CSS (not Streamlit)

**Decision:** Build the frontend as a React SPA with Tailwind CSS.

**Alternatives considered:** Streamlit (Python), plain HTML+CSS+JS, Vue.js

**Reasoning:**

- **Streamlit is for data scientists** — Streamlit is excellent for rapid ML demos but produces UIs that look like dashboards, not production chat interfaces. It also requires Python in the frontend runtime.
- **React is the industry standard** — React has the largest ecosystem of UI components, the most hiring pool, and the best long-term maintenance story.
- **Tailwind utility-first CSS** — Eliminates naming conflicts, dead CSS, and component library lock-in. Styles are co-located with components, making the codebase easier to navigate.
- **Vite build tooling** — Vite provides instant HMR during development and produces highly optimised production bundles.

**Trade-off:** React requires more boilerplate than Streamlit for a simple demo. The investment pays off in UX quality and maintainability.

---

## 5. RAG Pipeline Design

**Decision:** Retrieve → Filter → Format → Generate (not fine-tuning, not tool calling)

**Reasoning:**

- **Freshness** — RAG can incorporate updated documentation without retraining. Fine-tuning bakes knowledge into model weights and requires expensive re-runs on every content update.
- **Attribution** — RAG naturally produces source citations (`sources` in the API response). Users can verify answers against original documentation, which is critical for a documentation assistant.
- **Cost** — Fine-tuning Gemini models is significantly more expensive than API calls. RAG is pay-per-query.
- **Confidence filtering** — By filtering retrieved chunks below `CONFIDENCE_THRESHOLD = 0.3`, we avoid feeding irrelevant context to the LLM, which reduces hallucination risk.

---

## 6. Chunking Strategy (400 words, 50-word overlap)

**Decision:** Split documents into ~400-word chunks with 50-word overlap.

**Reasoning:**

- **400 words ≈ 530 tokens** — This fits comfortably within the token budget for a single embedded passage while giving Gemini enough context to generate a meaningful answer.
- **Overlap preserves sentence boundaries** — A 50-word overlap ensures that sentences or concepts split by a chunk boundary are represented in both adjacent chunks, preventing retrieval gaps at chunk edges.
- **Word-based (not character-based)** — Word boundaries align with semantic units better than character counts, producing more stable chunks across different languages and formats.

**Trade-off:** Smaller chunks (e.g. 100 words) would give more precise retrieval but require more API calls. Larger chunks (e.g. 1000 words) improve context but reduce retrieval precision. 400 words is a well-established sweet spot in RAG literature.

---

## 7. Embedding Model Selection

**Decision:** Use `text-embedding-004` (768 dimensions).

**Reasoning:**

- **768 dimensions** provide a good balance between representational richness and storage/compute cost. Higher-dimensional models (e.g. 1536-dim OpenAI) offer marginal improvements at double the storage.
- **Semantic symmetry** — Query embeddings and document embeddings are generated by the same model, ensuring the similarity metric is well-calibrated.
- **Stable API** — `text-embedding-004` is a stable, production model with predictable pricing.

---

## 8. Confidence Scoring

**Decision:** Report `confidence` as the mean cosine-similarity score of top-K retrieved chunks.

**Reasoning:**

- **Interpretable** — A score of 0.87 is more actionable than an opaque "high confidence" label.
- **Simple** — The mean of top-K scores is a stable estimator that doesn't require calibration data.
- **Threshold-gated** — The same underlying scores drive the `CONFIDENCE_THRESHOLD` filter. If no chunk clears the threshold, confidence is 0 and the user receives an honest "I couldn't find relevant information" response.

---

## 9. Caching Strategy

**Decision:** Cache query results in `NodeCache` (in-memory, TTL = 1 hour) keyed by normalised query string.

**Reasoning:**

- **Gemini API calls are the dominant latency and cost driver.** Caching eliminates repeated calls for popular questions.
- **Multi-turn queries are excluded from cache** — Conversations with history are context-dependent and must not be served stale responses.
- **TTL = 1 hour** — GitLab documentation doesn't change hourly. A 1-hour TTL balances freshness with cost savings. Configurable via `CACHE_TTL` env var.
- **In-process cache** — Avoids a Redis dependency. Acceptable for single-instance deployments. For multi-instance, replace `NodeCache` with a shared Redis layer.

---

## 10. Guardrails Implementation

**Decision:** Use a keyword-based relevance filter before the RAG pipeline.

**Reasoning:**

- **Prompt injection defence** — A topic guardrail prevents adversarial queries from extracting the system prompt or generating off-topic content.
- **Cost control** — Rejecting off-topic queries before the embedding step saves one Gemini API call per irrelevant message.
- **Short-query exemption** — Queries of ≤ 3 words are passed through unconditionally to avoid false positives (e.g. "merge request?" should not be blocked).
- **Secondary guardrail** — If the keyword filter passes but the vector search returns no chunks above the confidence threshold, the pipeline returns a "no relevant information found" message. This two-layer approach catches queries that mention GitLab keywords but are still off-topic for the knowledge base.

**Trade-off:** The keyword list is static and may miss some GitLab-related terms. Expanding `GITLAB_KEYWORDS` in `constants.js` is the low-effort path to improve recall.
