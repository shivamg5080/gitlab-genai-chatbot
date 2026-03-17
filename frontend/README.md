# GitLab AI Assistant — Frontend

A production-ready React frontend for the GitLab GenAI chatbot, built with React 18, Tailwind CSS, and axios.

## Prerequisites

- Node.js 16+ and npm 8+
- The backend API running (see `../backend/`)

## Setup

```bash
cd frontend

# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and set REACT_APP_API_URL to your backend URL (default: http://localhost:5000/api)
```

## Running in Development

```bash
npm start
```

Opens [http://localhost:3000](http://localhost:3000) in your browser. The page reloads automatically on file changes.

## Production Build

```bash
npm run build
```

Outputs optimised static assets to the `build/` directory. Serve with any static file server:

```bash
# Example with serve
npx serve -s build -l 3000
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `REACT_APP_API_URL` | `http://localhost:5000/api` | Backend API base URL |
| `REACT_APP_APP_NAME` | `GitLab AI Assistant` | App name shown in the header |

## Project Structure

```
frontend/
├── public/
│   ├── index.html          # HTML template
│   └── manifest.json       # PWA manifest
├── src/
│   ├── components/
│   │   ├── ChatInterface.jsx   # Root chat layout
│   │   ├── Header.jsx          # App header with logo
│   │   ├── MessageList.jsx     # Scrollable message thread
│   │   ├── InputBox.jsx        # Textarea + send button
│   │   ├── SourceAttribution.jsx  # Collapsible source cards
│   │   ├── FeedbackButtons.jsx    # 👍 / 👎 rating
│   │   ├── LoadingSpinner.jsx     # Typing indicator
│   │   └── ErrorAlert.jsx         # Dismissable error banner
│   ├── hooks/
│   │   └── useChat.js          # Chat state & API integration
│   ├── services/
│   │   └── apiService.js       # Axios API client
│   ├── App.jsx
│   ├── index.js
│   └── index.css               # Tailwind + custom styles
├── .env.example
├── package.json
├── tailwind.config.js
└── postcss.config.js
```

## Key Features

- **Markdown rendering** — assistant responses support full Markdown via `react-markdown`
- **Source attribution** — collapsible cards showing document sources with relevance badges
- **Conversation history** — last 10 messages sent as context to the API
- **Feedback** — per-message thumbs up/down submitted to `/api/chat/feedback`
- **Error handling** — auto-dismissing error alerts with graceful fallback
- **Responsive** — works on mobile and desktop
- **Accessibility** — semantic HTML, ARIA labels, keyboard navigation

## Running Tests

```bash
npm test
```
