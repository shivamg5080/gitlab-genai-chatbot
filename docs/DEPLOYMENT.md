# Deployment Guide

## Local Development

### Prerequisites

| Tool | Minimum version |
|------|----------------|
| Node.js | 18.x |
| npm | 9.x |
| Git | 2.x |

### Quick start

```bash
# 1. Clone the repository
git clone https://github.com/your-org/gitlab-genai-chatbot.git
cd gitlab-genai-chatbot

# 2. Set up backend environment
cp backend/.env.example backend/.env
# Edit backend/.env and add your GEMINI_API_KEY

# 3. Install and start the backend
cd backend
npm install
npm run dev          # starts on http://localhost:5000

# 4. In a new terminal — set up and start the frontend
cd frontend
npm install
npm start            # starts on http://localhost:3000

# 5. (Optional) Run the data ingestion pipeline
cd data-ingestion
cp .env.example .env
# Edit .env and add your GEMINI_API_KEY
npm install
npm run ingest
```

### Environment variables (backend)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `GEMINI_API_KEY` | ✅ | — | Google Gemini API key |
| `PORT` | ❌ | `5000` | Backend HTTP port |
| `NODE_ENV` | ❌ | `development` | Runtime environment |
| `FRONTEND_URL` | ❌ | `http://localhost:3000` | Allowed CORS origin |
| `RATE_LIMIT_WINDOW_MS` | ❌ | `900000` | Rate limit window (ms) |
| `RATE_LIMIT_MAX_REQUESTS` | ❌ | `100` | Max requests per window |
| `CACHE_TTL` | ❌ | `3600` | Query cache TTL (seconds) |
| `VECTOR_STORE_PATH` | ❌ | `./vectors/faiss.index` | Path to FAISS index |
| `DOCUMENTS_PATH` | ❌ | `./vectors/documents.json` | Path to documents manifest |

### Environment variables (frontend)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_API_URL` | ❌ | `http://localhost:5000` | Backend API base URL |

---

## Backend Deployment — Render.com

Render is recommended for the backend because it supports Node.js natively, provides free TLS, and has straightforward environment variable management.

### Step-by-step

1. **Create a Render account** at [render.com](https://render.com) and connect your GitHub repository.

2. **Create a new Web Service:**
   - Click **New → Web Service**
   - Connect your repository
   - Set the **Root Directory** to `backend`
   - Set the **Build Command** to `npm install`
   - Set the **Start Command** to `npm start`
   - Select **Node** as the runtime
   - Choose the **Free** plan (or paid for always-on instances)

3. **Set environment variables** in the Render dashboard under *Environment*:

   | Key | Value |
   |-----|-------|
   | `GEMINI_API_KEY` | Your Gemini API key |
   | `NODE_ENV` | `production` |
   | `FRONTEND_URL` | `https://your-app.vercel.app` (set after frontend deployment) |
   | `RATE_LIMIT_MAX_REQUESTS` | `50` (stricter for production) |
   | `CACHE_TTL` | `3600` |

4. **Deploy:** Click **Create Web Service**. Render builds and deploys automatically.

5. **Verify:** Visit `https://your-app.onrender.com/api/health`. You should see:
   ```json
   { "status": "ok", "vectorStore": { "loaded": true } }
   ```

### Uploading the FAISS index

The FAISS index (`backend/vectors/faiss.index`) must be present for the backend to serve queries. Options:

- **Commit the index to Git** (simplest): Run `npm run ingest` locally, commit `backend/vectors/`, and push. Render will include the files in the deployment.
- **Environment-based path**: Set `VECTOR_STORE_PATH` and `DOCUMENTS_PATH` to point to a mounted Render Disk (paid feature) for larger indexes that exceed Git's LFS limits.

> **Note:** Render free-tier instances spin down after 15 minutes of inactivity. The first request after spin-down will take 30–60 seconds. Upgrade to a paid instance for always-on behaviour.

---

## Frontend Deployment — Vercel

Vercel is the recommended frontend host because it integrates directly with GitHub, provides automatic deployments on push, and has an excellent free tier.

### Step-by-step

1. **Create a Vercel account** at [vercel.com](https://vercel.com) and import your GitHub repository.

2. **Configure the project:**
   - Set the **Root Directory** to `frontend`
   - Set the **Build Command** to `npm run build`
   - Set the **Output Directory** to `dist`
   - Set the **Install Command** to `npm install`

3. **Set environment variables** in the Vercel dashboard under *Settings → Environment Variables*:

   | Key | Value |
   |-----|-------|
   | `VITE_API_URL` | `https://your-app.onrender.com` |

4. **Deploy:** Click **Deploy**. Vercel builds and deploys the React app.

5. **Verify:** Visit your Vercel URL and send a test message.

### Automatic deployments

Vercel automatically redeploys the frontend on every push to the `main` branch. To deploy a different branch, configure it in *Settings → Git → Production Branch*.

---

## Data Ingestion in Production

The data ingestion pipeline is an **offline process** — it runs once (or periodically) to rebuild the knowledge base and is not part of the live serving infrastructure.

### Recommended workflow

```bash
# 1. Run the pipeline locally (or in CI)
cd data-ingestion
npm run ingest

# 2. Commit the generated artefacts
git add ../backend/vectors/
git commit -m "chore: refresh vector index"
git push

# 3. Render auto-deploys the backend with the new index
```

### Running in CI (GitHub Actions example)

```yaml
name: Refresh Knowledge Base
on:
  schedule:
    - cron: '0 3 * * 0'   # Weekly at 03:00 UTC on Sundays
  workflow_dispatch:

jobs:
  ingest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '18'
      - name: Install data-ingestion deps
        run: npm install
        working-directory: data-ingestion
      - name: Run pipeline
        env:
          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
        run: npm run ingest
        working-directory: data-ingestion
      - name: Commit updated vectors
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add backend/vectors/
          git diff --staged --quiet || git commit -m "chore: auto-refresh vector index [skip ci]"
          git push
```

---

## Monitoring and Logging

### Health check endpoint

The `/api/health` endpoint is designed for use with:

- **Render health checks**: Set the health check path to `/api/health` in the Render dashboard.
- **UptimeRobot / BetterUptime**: Create an HTTP monitor pointing at `https://your-app.onrender.com/api/health`.

### Application logs

The backend uses **Winston** with JSON-formatted log entries. On Render, logs are available in the *Logs* tab of the dashboard.

Key log events to monitor:

| Log message | Severity | Action |
|-------------|----------|--------|
| `Vector store loaded successfully` | INFO | Normal startup — no action |
| `Failed to load FAISS index` | ERROR | Re-run ingestion pipeline; check `VECTOR_STORE_PATH` |
| `Gemini API error` | ERROR | Check `GEMINI_API_KEY`; verify quota |
| `Rate limit exceeded` | WARN | Consider raising `RATE_LIMIT_MAX_REQUESTS` or adding auth |
| `Cache hit` | DEBUG | Normal — high cache hit rate reduces costs |

### Error alerting

For production use, consider forwarding Winston logs to a log aggregation service (e.g., **Datadog**, **Logtail**, **Papertrail**) by adding a transport to `backend/src/middleware/logger.js`.

---

## CORS Configuration

The backend only allows requests from `FRONTEND_URL`. In production:

1. Deploy the frontend first to get its URL.
2. Set `FRONTEND_URL=https://your-app.vercel.app` in the Render environment.
3. Redeploy the backend.

For local development, the default `http://localhost:3000` is pre-configured.

---

## Updating the Application

### Backend update

```bash
# Edit backend source, then:
git add backend/
git commit -m "feat: ..."
git push
# Render auto-deploys
```

### Frontend update

```bash
git add frontend/
git commit -m "feat: ..."
git push
# Vercel auto-deploys
```

### Knowledge base update

```bash
cd data-ingestion
npm run ingest
git add ../backend/vectors/
git commit -m "chore: refresh knowledge base"
git push
# Render auto-deploys with new index
```
