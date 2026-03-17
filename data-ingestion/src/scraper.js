'use strict';

require('dotenv').config();

const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs');
const path = require('path');
const winston = require('winston');

// ── Logger ────────────────────────────────────────────────────────────────────

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `${timestamp} [${level.toUpperCase()}] ${message}${extra}`;
    }),
  ),
  transports: [new winston.transports.Console()],
});

// ── Configuration ─────────────────────────────────────────────────────────────

const GITLAB_URLS = [
  'https://about.gitlab.com/handbook/',
  'https://about.gitlab.com/direction/',
  'https://about.gitlab.com/handbook/values/',
  'https://about.gitlab.com/handbook/product/',
  'https://about.gitlab.com/handbook/engineering/',
  'https://about.gitlab.com/handbook/people-group/',
];

const RAW_DATA_DIR = path.join(__dirname, '..', 'data', 'raw');
const REQUEST_DELAY_MS = 2000;
const REQUEST_TIMEOUT_MS = 15000;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Returns a Promise that resolves after `ms` milliseconds.
 * @param {number} ms
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Derives a safe filename from a URL (strips protocol + slashes).
 * @param {string} url
 * @returns {string}
 */
function urlToFilename(url) {
  return url.replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9]/g, '_') + '.json';
}

// ── Core scraping ─────────────────────────────────────────────────────────────

/**
 * Fetches a single GitLab page, strips boilerplate HTML, and extracts
 * meaningful text content together with its title.
 *
 * @param {string} url
 * @returns {Promise<{url: string, title: string, content: string, scrapedAt: string}>}
 */
async function scrapePage(url) {
  logger.info('Scraping page', { url });

  const response = await axios.get(url, {
    timeout: REQUEST_TIMEOUT_MS,
    headers: {
      'User-Agent':
        'Mozilla/5.0 (compatible; GitLabDocBot/1.0; +https://github.com/gitlab-genai-chatbot)',
    },
  });

  const $ = cheerio.load(response.data);

  // Remove boilerplate elements that add noise without information value
  $('script, style, nav, footer, header, noscript, iframe, .navigation, .sidebar').remove();

  const title = $('title').first().text().trim() || url;

  // Collect text from paragraphs, headings, and list items
  const textParts = [];

  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const text = $(el).text().trim();
    if (text) textParts.push(text);
  });

  $('p').each((_, el) => {
    const text = $(el).text().trim();
    if (text.length > 20) textParts.push(text);
  });

  $('li').each((_, el) => {
    const text = $(el).text().trim();
    if (text.length > 10) textParts.push(`• ${text}`);
  });

  const content = textParts.join('\n').trim();

  return {
    url,
    title,
    content,
    scrapedAt: new Date().toISOString(),
  };
}

/**
 * Scrapes all URLs in {@link GITLAB_URLS} sequentially (with a polite delay
 * between requests), persists each result as a JSON file in `data/raw/`, and
 * returns the full array of scraped documents.
 *
 * Failed URLs are skipped and logged; they do not abort the run.
 *
 * @returns {Promise<Array<{url: string, title: string, content: string, scrapedAt: string}>>}
 */
async function scrapeAll() {
  if (!fs.existsSync(RAW_DATA_DIR)) {
    fs.mkdirSync(RAW_DATA_DIR, { recursive: true });
  }

  const documents = [];

  for (let i = 0; i < GITLAB_URLS.length; i++) {
    const url = GITLAB_URLS[i];

    try {
      const doc = await scrapePage(url);

      if (!doc.content || doc.content.length < 100) {
        logger.warn('Page yielded very little content — skipping', { url });
        continue;
      }

      const filename = urlToFilename(url);
      const filepath = path.join(RAW_DATA_DIR, filename);
      fs.writeFileSync(filepath, JSON.stringify(doc, null, 2), 'utf8');
      logger.info('Saved raw document', { filename, contentLength: doc.content.length });

      documents.push(doc);
    } catch (err) {
      logger.error('Failed to scrape page — skipping', { url, error: err.message });
    }

    // Polite delay between requests (skip delay after last URL)
    if (i < GITLAB_URLS.length - 1) {
      await sleep(REQUEST_DELAY_MS);
    }
  }

  logger.info('Scraping complete', { total: documents.length, failed: GITLAB_URLS.length - documents.length });
  return documents;
}

// ── Entry point ───────────────────────────────────────────────────────────────

if (require.main === module) {
  scrapeAll()
    .then((docs) => {
      logger.info(`Scraper finished. Saved ${docs.length} document(s) to ${RAW_DATA_DIR}`);
    })
    .catch((err) => {
      logger.error('Scraper crashed', { error: err.message });
      process.exit(1);
    });
}

module.exports = { scrapePage, scrapeAll, GITLAB_URLS };
