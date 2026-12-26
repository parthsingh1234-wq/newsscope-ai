# NewsScope AI

**See the complete picture.**

NewsScope AI is a full-stack AI news intelligence platform that collects reporting from international and Indian publishers via public RSS feeds (including dedicated AI, technology and sports section feeds) and public news-search RSS feeds, groups reports about the same real-world event, compares how different newsrooms covered it, and makes the archive searchable in plain language. Every article card links to the original publisher.

It is built to be honest by design: it never fabricates articles, never reproduces full paywalled content, respects `robots.txt` and publisher access controls when extracting public article text, labels publisher-supplied RSS article bodies separately from page-extracted text, never labels a publisher as biased, and never pretends an unavailable publisher is connected.

---

## What it does

- **News collection & article-text enrichment** — concurrent RSS collection from **19 active publishers across 41 verified feeds** (main news feeds plus dedicated AI, technology, business, science, cricket and sports sections such as BBC technology/cricket, The Guardian AI/cricket, OpenAI News, Google AI Blog, Hugging Face Blog, TechCrunch AI, The Verge AI, Ars Technica AI, MIT Technology Review AI and ESPNcricinfo), with retries, timeouts, per-feed caps, sponsored-link filtering, URL/title/content normalization and deduplication. When a publisher supplies a rich article body in its own feed (`content:encoded` / `content`), it is stored as publisher-provided text (`content_status="feed_content"`). For newly collected reports without such a body, the backend politely fetches the linked public article page (declared bot user-agent, `robots.txt` respected, per-host rate limit, bounded timeout/size, no paywall/login/bot-challenge bypass) to extract capped article text (`content_status="extracted"`) for richer embeddings, search and AI grounding. When a publisher blocks access, the RSS summary is kept and the failure is recorded honestly. Three publishers without accessible feeds (Reuters, AP, The Indian Express) are shown transparently as unavailable.
- **Live global news discovery** — public search feeds from **Bing News and Google News** extend coverage beyond the configured publishers. When a query has fewer than 8 exact local hits (for example a person or topic outside the top-stories feeds) or when the user clicks **Search live web**, `GET /search` searches both providers concurrently, keeps stories that meaningfully match the query's terms, stores new direct publisher links as articles under disabled `live_search` sources, politely extracts their public pages (up to 6 per query) and embeds them immediately. Google News links remain headline-only records pointing at Google News because its RSS does not expose the publisher URL; they are never described as full-text articles. Query results are cached for 10 minutes; `force_live=true` bypasses the cache and `live=false` disables discovery for a request.
- **Explore News** — hybrid search blending semantic similarity and keyword relevance (52% / 48%), with exact-phrase and full-query-term coverage boosts so entity queries such as “Harry Brook” rank real Harry Brook coverage above partial matches like “Harry Potter”. Pure semantic and keyword modes, publisher/category/region/date/**full-text-only** filters, and per-result score breakdowns. Headlines, publisher summaries, publisher RSS bodies and page-extracted text all contribute to matches and embeddings.
- **AI-focused coverage** — a dedicated `Artificial Intelligence` category, classifies AI labs, models, chips and policy stories, and the AI Analysis page includes a **Latest AI news & research coverage** panel fed by the dedicated AI sources (OpenAI, Google AI, Hugging Face, TechCrunch AI, The Verge AI, Ars Technica AI, MIT Technology Review AI, The Guardian AI and more).
- **Event clusters** — agglomerative cosine clustering with a 72-hour window, named-entity overlap, centroid validation and a two-publisher minimum. Syndicated copies stay attached to their original instead of becoming fake events.
- **Coverage comparison** — for each corroborated event: who covered it, shared claims, single-publisher claims, differing accounts (conflicting numbers/negations), distinctive framing keywords, common topics, publication timeline and entities. It never rates or labels publishers.
- **AI analysis** — cited event synthesis and article briefs grounded in headlines, publisher summaries, publisher-provided RSS article bodies and publicly extracted article text where available. Event syntheses are sectioned (`WHAT HAPPENED`, `WHERE REPORTS AGREE`, `WHERE THEY DIFFER`, `CONTEXT`, `WHAT REMAINS UNCLEAR`); article briefs use `WHAT HAPPENED`, `WHY IT MATTERS`, `WHAT REMAINS UNCLEAR` and report `content_basis` plus `content_status` so RSS-feed bodies and page-extracted text are labelled distinctly. Works with no API key using local extractive summarization; a cloud LLM (OpenRouter, OpenAI, OpenAI-compatible, or Gemini) can be enabled server-side with automatic fallback and in-memory result caching.
- **Trending topics** — entity- and keyword-aware ranking over 24h/48h/3d/7d windows, weighted by volume, publisher breadth and recency, with generic headline vocabulary filtered out.
- **Accounts & bookmarks** — email/password registration, JWT sessions and private bookmarks. Reading, search, clusters and comparisons need no account.
- **Operations dashboard** — live backend health (including how many articles have full article text), embedding engine status, source status table and admin actions (collect / backfill article text / reprocess) protected by an API key.
- **UI** — React + Vite + Tailwind, light/dark mode (dark by default), responsive mobile drawer and desktop layout, deep-navy/charcoal surfaces with blue accents.

---

## Architecture

```
                    ┌──────────────────────────────┐
                    │   GitHub Actions (every 30m) │
                    │  POST /admin/collect + key   │
                    └──────────────┬───────────────┘
                                   │
  Public RSS feeds (41) ──► FastAPI backend (Render free) ──► Supabase PostgreSQL
  19 publishers + AI/tech/    │  collectors → normalize → dedupe      (or SQLite locally)
  sport sections; polite      │  polite text enrichment → embeddings
  page extraction; live       │  clustering → summaries → comparison
  Bing/Google News discovery  │  search / events / trending / admin
                              ▼
                    React + Vite SPA (Vercel free)
                    Overview · Explore · Global · India · Events
                    Comparison · AI Analysis · Trending · Bookmarks · Settings
```

**Backend:** FastAPI, SQLAlchemy 2, Pydantic 2, feedparser, httpx, BeautifulSoup4, lxml, Trafilatura, scikit-learn, NumPy, PyJWT, psycopg 3.
**Frontend:** React 18, Vite 6, Tailwind CSS 3, React Router 6, Axios, Lucide, Recharts, Framer Motion, Vitest + Testing Library.
**NLP:** Sentence Transformers `all-MiniLM-L6-v2` when available; a built-in lightweight 384-dimension hashing vectorizer is the default so the stack runs on free tiers and Python 3.14. NER uses spaCy when installed, otherwise a deterministic gazetteer + capitalized-phrase extractor.

---

## Repository layout

```
newsscope-ai/
├── .github/workflows/
│   ├── news-collection.yml      # cron: every 30 minutes + manual dispatch
│   └── ci.yml                   # backend pytest + frontend tests/build
├── backend/
│   ├── app/
│   │   ├── api/routes/          # articles, search, events, trending, sources,
│   │   │                        # analytics, auth, bookmarks, admin
│   │   ├── collectors/          # registry, RSS collector, polite article-text
│   │   │                        # extractor, collection service + CLI
│   │   ├── core/                # settings, logging, security, rate limiter
│   │   ├── database/            # engine/session, source seeding
│   │   ├── models/              # SQLAlchemy models
│   │   ├── processing/          # text, classifier, entities, embeddings, dedup,
│   │   │                        # clustering, trending, summarizer, comparison
│   │   ├── schemas/             # Pydantic request/response models
│   │   ├── services/            # search, live global discovery, analytics, AI provider
│   │   └── main.py              # app factory, middleware, /, /health
│   ├── migrations/
│   │   ├── 001_initial_schema.sql   # PostgreSQL/Supabase schema + indexes
│   │   ├── 002_pgvector_optional.sql# optional, not yet read by the app
│   │   └── 003_article_content_enrichment.sql # content status/error columns
│   ├── tests/                   # 84 pytest tests
│   ├── requirements.txt
│   ├── requirements-ai.txt      # optional sentence-transformers + torch
│   ├── .env.example
│   └── pytest.ini
├── frontend/
│   ├── src/
│   │   ├── components/          # ArticleCard, EventCard, Layout, modals, ...
│   │   ├── context/             # Theme, Toast, Auth
│   │   ├── hooks/               # useApi
│   │   ├── pages/               # one file per navigation page
│   │   ├── services/api.js      # Axios client, retry, error normalization
│   │   ├── test/                # 42 Vitest tests
│   │   └── utils/               # formatters, constants
│   ├── vercel.json
│   ├── .env.example
│   └── package.json
├── render.yaml                  # Render Blueprint for the backend
├── .gitignore
└── README.md
```

---

## Publisher coverage

| Publisher | Region | Integration | Status | Notes |
| --- | --- | --- | --- | --- |
| BBC News | Global | RSS (6 feeds) | Active | News, technology, science, business, sport and cricket feeds |
| CNN | Global | RSS | Active | `rss.cnn.com/rss/edition_world.rss` |
| Sky News | Global | RSS (3 feeds) | Active | Home, world and technology feeds |
| The Guardian | Global | RSS (5 feeds) | Active | World, AI, UK technology, sport and cricket feeds |
| Al Jazeera | Global | RSS | Active | All-news feed |
| TechCrunch | Global | RSS | Active | AI section feed |
| The Verge | Global | RSS (2 feeds) | Active | AI section and main feed |
| Ars Technica | Global | RSS | Active | AI section feed |
| MIT Technology Review | Global | RSS | Active | AI topic feed |
| OpenAI News | Global | RSS | Active | Official OpenAI news feed |
| Google AI Blog | Global | RSS | Active | Official Google AI feed |
| Hugging Face Blog | Global | RSS | Active | Official Hugging Face blog feed |
| ESPNcricinfo | Global | RSS | Active | Cricket news feed |
| NDTV | India | RSS (3 feeds) | Active | Top stories, gadgets and sports feeds |
| India Today | India | RSS (2 feeds) | Active | Home and additional news feed |
| The Hindu | India | RSS (3 feeds) | Active | National, technology and sport feeds |
| Times of India | India | RSS (2 feeds) | Active | Top stories and additional news feed |
| Hindustan Times | India | RSS (4 feeds) | Active | India news, cricket, technology and business feeds |
| The Economic Times | India | RSS (2 feeds) | Active | Top stories and tech feeds |
| Reuters | Global | Authorized API | **Unavailable** | Public RSS endpoint returned HTTP 404. Requires a licensed API; not scraped. |
| Associated Press | Global | Authorized API | **Unavailable** | Public feed returned HTTP 403. Requires an AP Content API license; not scraped. |
| The Indian Express | India | Authorized API | **Unavailable** | Public feeds returned HTTP 403 in our collection environment. Requires an authorized feed/API; not scraped. |

That is **22 publishers: 19 active across 41 verified feed URLs, plus 3 shown transparently as unavailable** (see `backend/app/collectors/registry.py`). Live global discovery through Bing News and Google News is separate and creates disabled `integration_type="live_search"` sources on demand; it is not counted as a configured publisher.

The three unavailable publishers are seeded as `enabled=false`, `status="unavailable"`, with the reason stored in `sources.notes` and shown in the UI. `app/collectors/authorized_api.py` is a credential-gated adapter stub for when an agreement exists (`REUTERS_API_KEY`, `AP_API_KEY`, `INDIAN_EXPRESS_API_KEY`); it never fakes data.

**What is stored:** metadata, headlines, links, permitted RSS summaries (trimmed to 700 characters), publisher-provided RSS article bodies when the feed supplies them (`content:encoded` / `content`, stored as `feed_content`, capped at 16,000 chars), and capped text extracted politely from linked public article pages where the publisher allows it (`extracted`, `articles.content`, up to 16,000 chars), plus extraction status/error metadata, timestamps, embeddings and derived analysis.

Page extraction identifies itself with a declared bot user-agent, checks `robots.txt`, waits between requests to the same host, bounds timeouts and response sizes, and never bypasses paywalls, logins or bot challenges. Pages that are blocked, paywalled, too short or mismatched are recorded with a status (`robots_blocked`, `http_error`, `fetch_error`, `unsupported_content`, `no_content`, `unsafe_url`) and keep only their feed summary. Stored body text is honestly attributed: `content_status="feed_content"` means the publisher supplied it in its own RSS feed, while `content_status="extracted"` means it was extracted from the linked public article page. Both count as available article text for embeddings, search, `with_content` and AI grounding. The API never returns the full stored body; it exposes a short attributed preview (`content_excerpt`, max 900 chars), word count and coverage flags. Public coverage varies by publisher and can change at any time.

---

## Local development

**Prerequisites:** Python 3.12+ (tested on 3.14.3), Node.js 20+ (tested on 24), npm.

### 1. Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1          # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
Copy-Item .env.example .env            # edit ADMIN_API_KEY and JWT_SECRET
uvicorn app.main:app --reload --port 8000
```

The default local database is SQLite (`backend/newsscope.db`). Tables are created and sources seeded on first start. To fill it with real headlines from the live feeds:

```powershell
# Option A: CLI
python -m app.collectors.run_collection

# Option B: protected admin endpoint (PowerShell)
Invoke-RestMethod -Method Post http://127.0.0.1:8000/admin/collect `
  -ContentType 'application/json' `
  -Headers @{ 'X-Admin-Key' = 'dev-admin-key-change-me' } `
  -Body '{}'
```

Collection enriches up to `CONTENT_MAX_ARTICLES_PER_RUN` (default 160) recent articles that do not already have stored text from public article pages when `CONTENT_ENRICHMENT_ENABLED=true` (default), re-embeds the articles that gained text, then deduplicates and clusters. Publisher-supplied RSS bodies are stored even when page extraction is disabled. To backfill older stored articles without waiting for the next scheduled sweep:

```powershell
# Target specific publishers and skip feed collection; up to 160 pages in one polite batch
python -m app.collectors.run_collection --enrich-only --enrich-limit 160 --enrich-max-age-hours 0 `
  --slugs "bbc-news,the-guardian,al-jazeera,india-today,the-hindu,hindustan-times,economic-times"

# Retry pages that previously failed (e.g. after a slow publisher recovers)
python -m app.collectors.run_collection --enrich-only --enrich-limit 40 --enrich-max-age-hours 0 `
  --slugs "cnn" --force-enrich
```

`--enrich-limited` runs only the page-extraction step (no embeddings/duplicates/clustering). Failed pages are skipped for `CONTENT_RETRY_FAILED_HOURS` (default 12) unless `--force-enrich` is passed. The admin **Backfill article text** button runs the same extraction for up to `CONTENT_MAX_ARTICLES_PER_RUN` articles and reprocesses the archive; the same can be triggered through `POST /admin/reprocess` with `{"enrich_content": true}`. The Settings page also exposes the polite-fetch rules and documents that slow publishers can make a backfill take a few minutes (admin API requests allow up to 300 seconds on the frontend).

Interactive API docs: <http://localhost:8000/docs>.

### 2. Frontend

```powershell
cd frontend
npm install
# Optional: only if your backend is not http://localhost:8000
# Copy-Item .env.example .env.local  and set VITE_API_URL
npm run dev
```

Open <http://localhost:5173>. The frontend defaults to `http://localhost:8000` when `VITE_API_URL` is unset.

### 3. Tests

```powershell
# Backend (84 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend (42 tests + production build)
cd ..\frontend
npm test
npm run build
```

Backend tests cover RSS parsing (including sponsored-link rejection and publisher `content:encoded` bodies), normalization, URL/text dedupe, polite content extraction (robots.txt allow/disallow/error handling, redirects, unsafe hosts, size/time limits, per-host rate limiting and crawl delay, paywall/short/mismatched text rejection, status persistence and retry cooldown), feed-body provenance (`feed_content` vs `extracted`, short previews, feed-body caveats), live global discovery (Bing News + Google News parsing, filtering, caching, disabled live sources, enrichment cap and failure handling), embeddings and hybrid/semantic/keyword search over full article text (including exact-phrase/entity ranking and `with_content`), clustering validity and cluster references, comparison/summary logic, content-grounded AI prompts and cache invalidation, provider-error fallback, trending, AI entity/trending coverage, auth/bookmarks, API endpoints, error handling, CORS, unavailable feeds, pagination and real DB insertion/retrieval. Tests are offline (`httpx.MockTransport`, fake extractors, mocked live feeds) and set `CONTENT_ENRICHMENT_ENABLED=false` in `tests/conftest.py`. Frontend tests cover API client behavior (retries, params, errors, auth headers, long admin timeouts), formatters, components, article-text provenance indicators, `ArticleBriefModal` content basis and feed-vs-page labels, live-search UI, page data flows and routing.

---

## Configuration

### Backend environment (`backend/.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `production` in deployment |
| `DATABASE_URL` | `sqlite:///./newsscope.db` | Supabase/Postgres URLs (`postgres://` or `postgresql://`) are normalized to `postgresql+psycopg://` |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins (no trailing slash) |
| `ADMIN_API_KEY` | empty (admin endpoints return 503) | Sent as `X-Admin-Key` for `/admin/*`; 401 when missing, 403 when wrong |
| `JWT_SECRET` | dev placeholder | HS256 signing secret for user tokens |
| `JWT_EXPIRE_MINUTES` | `10080` | Token lifetime (7 days) |
| `RATE_LIMIT_REQUESTS` / `RATE_LIMIT_WINDOW_SECONDS` | `240` / `60` | Per-IP in-memory sliding window (`/`, `/health`, docs excluded) |
| `EMBEDDING_MODE` | `lightweight` | `lightweight` (hashing, 384 dims) or `sentence_transformers` (auto-falls back with a visible reason) |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Model used when `sentence_transformers` mode is active |
| `AI_PROVIDER` | `none` | `none`, `openrouter`, `openai`, `openai_compatible`, `gemini` |
| `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_SECONDS` | — / `30` | Optional LLM configuration; kept server-side only |
| `CONTENT_ENRICHMENT_ENABLED` | `true` | Politely fetch linked public article pages to add capped article text for embeddings/search/AI; set `false` to skip page fetching (publisher RSS bodies are still stored) |
| `CONTENT_MAX_ARTICLES_PER_RUN` | `160` | Max pages attempted per collection/reprocess/backfill run |
| `CONTENT_MAX_AGE_HOURS` | `168` | Only recent articles are auto-enriched (`0` disables the age limit for manual backfill) |
| `CONTENT_RETRY_FAILED_HOURS` | `12` | Failed pages are skipped for this cooldown unless forced |
| `CONTENT_TIMEOUT_SECONDS` | `20` | Per-request timeout (robots.txt and page downloads) |
| `CONTENT_REQUEST_DELAY_SECONDS` | `0.8` | Minimum gap between requests to the same host (robots `Crawl-delay` wins when larger, capped at 10s) |
| `CONTENT_MAX_WORKERS` | `8` | Concurrent page fetches across different hosts |
| `CONTENT_MAX_CHARS` | `16000` | Cap on stored article text (`extracted` or `feed_content`) |
| `CONTENT_MIN_CHARS` | `250` | Minimum accepted extracted page text after validation |
| `CONTENT_MAX_RESPONSE_BYTES` | `8000000` | Max page response size before giving up (`unsupported_content`) |
| `LIVE_SEARCH_ENABLED` | `true` | Enable Bing News + Google News discovery during `/search` |
| `LIVE_SEARCH_TIMEOUT_SECONDS` | `10` | Per-provider timeout for live news-search RSS requests |
| `LIVE_SEARCH_MAX_RESULTS` | `25` | Max discovered articles stored per live search |
| `LIVE_SEARCH_ENRICH_LIMIT` | `6` | Max discovered direct publisher pages politely enriched per live search |
| `LIVE_SEARCH_CACHE_TTL_SECONDS` | `600` | In-memory TTL for cached live-search results per normalized query |
| `AUTO_CREATE_TABLES`, `SEED_SOURCES_ON_STARTUP` | `true` | Startup schema creation and source seeding |
| `CLUSTER_*`, `NEAR_DUPLICATE_THRESHOLD`, `SEARCH_DEFAULT_*` | tuned defaults | Processing thresholds |

Full list with comments: [`backend/.env.example`](backend/.env.example).

### Frontend environment (`frontend/.env.local` or Vercel env)

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Base URL of the deployed backend, e.g. `https://newsscope-ai-backend.onrender.com` (no trailing slash) |

Only `VITE_*` values are exposed to the browser. Never put API keys or secrets in frontend env variables.

---

## API reference

Base URL is the backend origin. All list endpoints are paginated.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Service info and endpoint directory |
| `GET` | `/health` | App/DB/embedding/AI status (503 if DB unreachable) |
| `GET` | `/articles` | Filter by `region`, `category`, `source`, `q` (also searches stored article text), `hours`, `include_duplicates`; returns preview fields (`content_excerpt`, `content_status`, `content_word_count`, `has_extracted_content`, `content_fetched_at`) — never the full body |
| `GET` | `/articles/{id}` | Single article with source (same short preview fields) |
| `GET` | `/articles/{id}/summary` | Cited brief with entities, `content_basis` (`extracted_article_text` / `publisher_summary` / headline), `content_status` (`extracted`, `feed_content` or null), `content_excerpt` and word count (never the full body); generated by the local summarizer or configured LLM |
| `GET` | `/search?q=` | Hybrid/semantic/keyword search with filters, `with_content=true` (only reports with stored article text), threshold and score breakdown. By default `live=true` also triggers Bing News + Google News discovery when exact local hits are fewer than 8; `force_live=true` searches live providers immediately (bypassing the cache) and `live=false` disables discovery. Response includes `live_search_used`, `live_results_added`, `live_results_enriched`, `live_search_sources` and `live_search_note` |
| `GET` | `/events` | Event clusters with filters, sort (`publishers`, `reports`, `recent`) and pagination |
| `GET` | `/events/{id}` | Cluster detail, member reports and cited synthesis (with `full_text_sources` coverage count) |
| `GET` | `/events/{id}/comparison` | Cross-media comparison (shared/exclusive/differing claims, framing, timeline) |
| `GET` | `/trending` | Trending topics for `window_hours` (1–168) |
| `GET` | `/sources` | Publisher registry; set `include_discovered=true` to include disabled `live_search` sources created by live discovery |
| `GET` | `/sources/status` | Collection status summary and per-source health |
| `GET` | `/analytics` | Article/event/source totals, `articles_with_content`, daily volume, categories, top entities |
| `POST` | `/auth/register` | Create account, returns JWT + user (409 on duplicate email) |
| `POST` | `/auth/login` | Sign in, returns JWT + user |
| `GET` | `/auth/me` | Current user (Bearer token) |
| `POST` | `/bookmarks` | Save bookmark `{ "article_id": id }` (Bearer token) |
| `GET` | `/bookmarks` | List current user's bookmarks (Bearer token) |
| `DELETE` | `/bookmarks/{article_id}` | Remove bookmark (Bearer token) |
| `POST` | `/admin/collect` | Collect and process feeds; optional `{ "source_slugs": [...] }` (`X-Admin-Key`) |
| `POST` | `/admin/reprocess` | Re-embed, flag near-duplicates and rebuild clusters; optional `{ "enrich_content": true }` first backfills public article text (`X-Admin-Key`) |

`/health` reports `dependencies.database` counts (`articles`, `events`, `sources`, `articles_with_content`) alongside embedding and AI provider status.

Errors use `{ "detail": "..." }`. Validation errors return 422; not found 404; unauthorized 401; wrong admin key 403; duplicate registration 409; rate limit 429 with `Retry-After`. Request processing time is exposed as `X-Process-Time`.

---

## How the intelligence works

1. **Collection & normalization** — each RSS entry (main feed plus verified section feeds per publisher) is parsed with feedparser, URLs are canonicalized (tracking parameters stripped), sponsored/redirect links are rejected, titles/summaries are cleaned, HTML is stripped, and articles are classified into categories (including a dedicated `Artificial Intelligence` category) with an entity-aware keyword classifier. Canonical URL is unique; title/content hashes are indexed. When a feed publishes rich body text (`content:encoded` / `content`), it is kept as `feed_content` (capped at 16,000 chars) and never labelled as page extraction.
2. **Deduplication** — exact URL/title/content repeats are skipped at insert. Near-duplicates across publishers are flagged with cosine similarity and attached to the original report instead of creating new events.
3. **Public article-text enrichment** — after feed collection (or via backfill/admin), up to `CONTENT_MAX_ARTICLES_PER_RUN` recent articles without stored text are fetched politely from their linked public pages. `robots.txt` is checked first and cached per origin; redirects to private/local addresses are refused, requests wait between hits to the same host (honouring `Crawl-delay` up to 10s), and time/size limits apply. `trafilatura` with a BeautifulSoup fallback extracts the body; paywall/bot markers, too-short text, headline mismatch and bodies that add nothing beyond the feed summary are rejected. Accepted text is capped (`CONTENT_MAX_CHARS`), stored in `articles.content` with `content_status`, `content_fetched_at` and `content_error`, and every attempt is timestamped so failures wait out `CONTENT_RETRY_FAILED_HOURS`. Full bodies are never returned by the API — only a ≤900-character attributed `content_excerpt`.
4. **Embeddings** — `lightweight` mode hashes word 1–2 grams into 384 dimensions with synonym expansion and L2 normalization. `sentence_transformers` mode loads `all-MiniLM-L6-v2`, caches it, and falls back to lightweight hashing with a visible `load_error` if the dependency or model is unavailable. Embeddings are stored as JSON lists on `articles.embedding`. The embedded text is headline + publisher summary + meaningful article text (`extracted` or `feed_content`, up to 1,600 chars when it adds content beyond the summary); articles that gain text are re-embedded immediately.
5. **Semantic search** — candidate articles (up to `SEARCH_MAX_CANDIDATES`) are scored by cosine similarity to the query embedding and by keyword overlap; hybrid mode blends semantic 52% / keyword 48%, with exact-phrase and full-query-term coverage boosts plus partial-match penalties so entity queries rank on-topic reporting first. Keyword matching and the `q` filter cover headlines, publisher summaries and stored article text (`extracted` and `feed_content`), with body-only matches weighted lower so they still surface. `with_content=true` restricts results to reports with available article text.
6. **Live global discovery** — when exact local hits are fewer than 8 (or the user asks for live search), `/search` queries public RSS endpoints from **Bing News** and **Google News** in parallel, keeps meaningfully matching stories, stores new direct-link publisher articles under disabled `live_search` sources, politely enriches up to 6 direct publisher pages, embeds them and retries the search. Google News redirect links do not expose a publisher URL, so those records stay headline-only. Discovered sources are hidden from `/sources` unless `include_discovered=true`; raw provider payloads are never exposed. Results are cached per normalized query for 10 minutes.
7. **Event clustering** — recent non-duplicate articles are grouped with agglomerative clustering (cosine, average linkage, distance threshold 0.42). Groups are validated by publication-time spread (72h window), shared entities, centroid similarity, and a minimum of 2 articles from 2 publishers. In lightweight hashing mode an additional token-overlap gate reduces false joins. Duplicates attach to the same event as their original.
8. **Comparison** — sentences from member headlines and stored article text are clustered by token overlap to find shared claims and single-publisher claims; numeric and negation differences are surfaced as “where accounts differ”. Distinctive terms are computed per publisher relative to the rest of the cluster. Output includes a disclaimer and source links; it makes no bias judgment.
9. **Summarization** — the local extractive summarizer builds cited event syntheses and article briefs from collected headlines, publisher summaries and stored article text, preferring full article text (`extracted` or `feed_content`) over summaries when available; each point carries its publisher and link. When an AI provider is configured, event prompts use sectioned report material (article text labelled by provenance, publisher summary, headline) and ask for a 200–300 word synthesis sectioned into `WHAT HAPPENED`, `WHERE REPORTS AGREE`, `WHERE THEY DIFFER`, `CONTEXT` and `WHAT REMAINS UNCLEAR`; article briefs ask for `WHAT HAPPENED`, `WHY IT MATTERS` and `WHAT REMAINS UNCLEAR` (under 140 words). Prompts restrict the model to supplied material, require uncertainty and conflicting reports to be preserved, and fall back to local output on any error. Outputs are labelled `local_extractive` or `ai:<provider>:<model>`; briefs also return `content_basis` and `content_status`, and caveats distinguish publisher RSS bodies from page-extracted text. AI results are cached in memory for one hour (keyed by the member reports/article content provenance and provider configuration, cache schema v5); fallback results are cached for two minutes.
10. **Trending** — entities and a curated set of evergreen keywords are scored across the selected window by article count, publisher breadth and recency, with generic headline words filtered out and token variants collapsed; entity extraction also sees stored article text when available.

---

## Database

Seven tables: `sources`, `articles`, `events`, `event_articles`, `users`, `bookmarks`, `search_history` — with foreign keys, cascade rules, unique constraints (`articles.canonical_url`, `event_articles(event_id, article_id)`, unique `event_articles.article_id`, `bookmarks(user_id, article_id)`, unique source name/slug and user email) and indexes for common filters/sorts.

- **Local:** SQLite file created automatically.
- **Production (Supabase):** run [`backend/migrations/001_initial_schema.sql`](backend/migrations/001_initial_schema.sql) in the Supabase SQL editor. It is idempotent and includes `updated_at` triggers. Alternatively leave `AUTO_CREATE_TABLES=true` and let SQLAlchemy create the tables on first boot (the migration is still recommended so indexes/constraints/triggers are explicit).
- **Content enrichment columns:** [`backend/migrations/003_article_content_enrichment.sql`](backend/migrations/003_article_content_enrichment.sql) adds `articles.content_status`, `content_fetched_at` and `content_error`. Local SQLite applies the same additive columns automatically in `init_db`; run 003 on existing Supabase/Postgres databases before deploying the enrichment code (the `articles.content` column already exists from 001).
- **pgvector:** [`backend/migrations/002_pgvector_optional.sql`](backend/migrations/002_pgvector_optional.sql) enables the `vector` extension and adds a nullable `embedding_vec vector(384)` column with an HNSW cosine index. **It is optional infrastructure only** — the current backend computes similarity in Python from `articles.embedding` and does not read or populate `embedding_vec`.

Connection notes: the backend accepts `postgres://` or `postgresql://` and converts them to `postgresql+psycopg://`. Automatic psycopg prepared statements are disabled so Supabase's transaction pooler (port 6543) and session pooler/direct connections both work. Include `?sslmode=require` in the URL. Use the connection string from Supabase → Connect; if your host is IPv4-only, use the pooler hostname.

---

## Free-tier deployment

The repository ships working configs for Supabase (database), Render (backend), Vercel (frontend) and GitHub Actions (scheduled collection). You need accounts on those services; no cloud deployment was performed as part of building this repo.

### Step 1 — Supabase (Postgres)

1. Create a free Supabase project.
2. In **SQL Editor**, run `backend/migrations/001_initial_schema.sql`, then `003_article_content_enrichment.sql` (and optionally `002_pgvector_optional.sql`).
3. Copy the connection string from **Connect** (session pooler or transaction pooler) and add `?sslmode=require` if it is not already present.

### Step 2 — Render (backend)

**Option A: Blueprint.** In Render, choose **New → Blueprint** and point it at this repository. `render.yaml` creates a free Python web service named `newsscope-ai-backend` with root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT` and health check `/health`.

Fill these environment variables in the Render dashboard:

| Key | Value |
| --- | --- |
| `DATABASE_URL` | Your Supabase connection string |
| `CORS_ORIGINS` | Your Vercel URL (e.g. `https://newsscope-ai.vercel.app`); add preview URLs if needed |
| `ADMIN_API_KEY` | A long random secret (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
| `JWT_SECRET` | Auto-generated by the Blueprint; or set your own long random value |
| `EMBEDDING_MODE` | `lightweight` (default; recommended for 512 MB free instances) |
| `AI_PROVIDER` | `none` unless you add an AI key |
| `CONTENT_ENRICHMENT_ENABLED` | `true` by default; set `false` on very constrained instances to skip public-page extraction |

Render injects `PORT`; do not set it manually. Once live, verify:

```bash
curl https://YOUR-BACKEND.onrender.com/health
```

**Option B: manual web service.** Same root directory, build/start commands and health check path; add the same environment variables.

### Step 3 — Vercel (frontend)

1. Import this repository in Vercel.
2. Set **Root Directory** to `frontend` (framework preset: Vite; build `npm run build`; output `dist`). `frontend/vercel.json` already configures the SPA rewrites, asset caching and basic security headers.
3. Add environment variable `VITE_API_URL=https://YOUR-BACKEND.onrender.com` for Production (and Preview if desired).
4. Deploy, then update Render's `CORS_ORIGINS` with the final Vercel domain and redeploy/restart the backend if it changed.

Routing works on refresh/deep links (e.g. `/events/2`, `/comparison/2`) because non-asset paths rewrite to `index.html`.

### Step 4 — GitHub Actions (collection every 30 minutes)

Add two repository secrets (**Settings → Secrets and variables → Actions**):

| Secret | Value |
| --- | --- |
| `BACKEND_URL` | `https://YOUR-BACKEND.onrender.com` (no trailing slash) |
| `ADMIN_API_KEY` | The same value configured on Render |

`.github/workflows/news-collection.yml` runs on `cron: "*/30 * * * *"` and on manual **Run workflow** (optional comma-separated `source_slugs` input). Each run POSTs to `/admin/collect` with `X-Admin-Key`, retries up to 3 times (20s apart, 300s timeout each) to survive Render cold starts, prints the JSON result and writes a summary table to the workflow run page. `ci.yml` runs the backend and frontend tests on pushes/PRs to `main`.

**First run:** trigger the workflow manually (**Actions → Scheduled news collection → Run workflow**) or POST `/admin/collect` yourself. Wait for it to finish, then confirm coverage in the UI Settings page or `GET /sources/status`.

### Post-deployment checklist

- [ ] `GET /health` returns `200` with `status: "ok"` and database `ok`
- [ ] `GET /sources/status` shows 19 active / 3 unavailable configured sources (plus any disabled live-search sources) and a recent collection time
- [ ] `GET /articles?page=1` returns real articles; `/events` has valid clusters when stories overlap
- [ ] `GET /analytics` reports `articles_with_content`; article/event responses expose previews and `full_text_sources`, never a full stored body
- [ ] Browser at the Vercel URL loads the Overview without CORS errors
- [ ] Search, event detail, comparison and AI Analysis load against the deployed backend
- [ ] Registering an account and saving/removing a bookmark persists across reloads
- [ ] `/admin/collect` without or with a wrong `X-Admin-Key` returns 401/403; with the right key (or the Actions run) succeeds
- [ ] Secrets exist only in Render/GitHub/Vercel dashboards — never committed

---

## Free-tier limits & operational caveats

| Service | Free-tier behaviour to plan for |
| --- | --- |
| **Render Free** | Web services spin down after ~15 minutes without traffic; the next request (including the scheduled POST) can take 30–60s to wake. 750 instance hours/month, 512 MB RAM, shared CPU, no persistent disk. In-memory rate limits reset on restart. Using SQLite on Render would lose data — always point `DATABASE_URL` at Supabase in production. |
| **Supabase Free** | ~500 MB database and 5 GB egress/month; projects can be paused after a week without activity (the 30-minute collection job and database queries keep it active). Two small compute instances may be provided depending on plan. Running out of DB space will fail inserts; prune old articles if you collect for a long time. |
| **Vercel Hobby** | Personal/non-commercial use, ~100 GB bandwidth/month. The SPA is static; all data comes from the backend. |
| **GitHub Actions** | Schedule is best-effort and can be delayed at busy times; scheduled workflows in public repos are disabled after 60 days without repo activity. Private repos get 2,000 minutes/month — 48 runs/day at 1 billed minute each is already ~1,440 min/month, and cold-start retries can push a run over one minute. Use a public repo or reduce frequency (e.g. hourly) if you hit the cap. |
| **Cold starts** | The UI shows a friendly “backend may be waking up” message on timeouts/network errors and retries once for GET requests. `/health` is never retried so cold-start diagnostics fail fast. |
| **Embeddings on free hosting** | `sentence_transformers` + PyTorch adds hundreds of MB of dependencies and memory; 512 MB free instances may not load it. `EMBEDDING_MODE=lightweight` is the supported default. |
| **Rate limits** | Default 240 requests/minute per IP per backend instance (in-memory, not shared across instances). Adjust with `RATE_LIMIT_REQUESTS` / `RATE_LIMIT_WINDOW_SECONDS`. |

---

## Optional AI provider

By default `AI_PROVIDER=none`: event synthesis and article briefs are generated locally from collected headlines/summaries with citations, no key and no external calls.

### OpenRouter cloud LLM (free models supported)

OpenRouter exposes an OpenAI-compatible API and hosts NVIDIA Nemotron models with a free tier. Set on the backend (key stays server-side):

```env
AI_PROVIDER=openrouter
AI_BASE_URL=https://openrouter.ai/api/v1    # default for AI_PROVIDER=openrouter
AI_MODEL=nvidia/nemotron-3.5-super-vl:free  # any model id from GET https://openrouter.ai/api/v1/models
AI_API_KEY=your-openrouter-key
AI_TIMEOUT_SECONDS=90
```

Nemotron 3.5 Super VL is a reasoning model. Left on, hidden reasoning consumed the entire token budget (2,000 tokens, empty answer) in testing, so `openrouter` requests send `reasoning: {"enabled": false}`: article briefs and event syntheses then finish in a few seconds (about 170 tokens for an event synthesis). The summarizer also uses generous token limits (900 for article briefs, 1,200 for event syntheses) and rejects responses cut off by the token limit so a partial summary never reaches the UI. Results are cached in memory for one hour. Free OpenRouter models have request/rate limits — when a request fails or times out, `/health`, AI Analysis and Settings show the provider's error and summaries fall back to `local_extractive`. Keys stay server-side and are never sent to the browser.

### Other hosted providers

```env
AI_PROVIDER=openai_compatible   # openai | openai_compatible | gemini
AI_API_KEY=your-server-side-key
AI_MODEL=gpt-4o-mini            # any model supported by your endpoint
AI_BASE_URL=https://api.openai.com/v1
AI_TIMEOUT_SECONDS=60
```

For Gemini use `AI_PROVIDER=gemini`, a Gemini API key and a Gemini model name. For Groq or other OpenAI-compatible hosts set `AI_PROVIDER=openai_compatible` and `AI_BASE_URL` to the provider's base URL. If the provider is not configured, times out, or returns an error, the service automatically falls back to the local summarizer and reports the engine used. The prompt instructs the model to use only the supplied reports, preserve uncertainty and conflicting reports, and avoid inventing facts.

---

## Verification status

Verified locally in this repository:

- Backend: **84/84 pytest tests pass** (offline; content extraction, live feeds and AI providers mocked, and `CONTENT_ENRICHMENT_ENABLED=false` in tests).
- Frontend: **42/42 Vitest tests pass**; production build succeeds (`vite build`, code-split chunks).
- Real collection against live feeds on **2026-12-26**: **19/19 active publishers succeeded** across 41 configured feed URLs, the 3 unavailable publishers stayed clearly marked, and **356 new articles were inserted** while 858 feed duplicates were skipped (64s total). **322 articles were published on 2026-12-26 IST** (since 00:00 IST), of which **113 have stored article text** (110 politely page-extracted, 3 publisher-supplied RSS bodies). The archive now holds **1,957 articles, 1,237 with stored article text (1,123 page-extracted + 114 publisher RSS bodies), 74 event clusters and 0 missing embeddings**: 1,885 articles belong to configured publishers and 72 are live-search records discovered on demand (17 live-search articles have article text; the youngest of which were extracted on 2026-12-26). Extraction by configured publisher (page-extracted + feed bodies / total): The Hindu 235/256, BBC News 167/229, The Guardian 134+30/194, Hindustan Times 149/184, The Economic Times 132+9/162, India Today 126/159, Al Jazeera 61/76, OpenAI News 38/50, TechCrunch 20/21, Hugging Face Blog 16/50, Google AI Blog 14/20, CNN 6/26, Times of India 11/164, NDTV 0+29/157, Sky News 0/36, ESPNcricinfo 0/54, The Verge 0+16/16, Ars Technica 0+20/20 and MIT Technology Review 0+10/10. The remaining reports honestly stay on RSS summaries: Times of India returned HTTP 403 (113), NDTV/ESPNcricinfo/Sky News block crawler access via `robots.txt` (202), CNN pages time out or are too short (19), and some recent reports have not been attempted yet. In the 2026-12-26 run, enrichment attempted 160 pages: 110 extracted, 33 `robots_blocked`, 16 `http_error` (HTTP 403) and 1 `no_content`. Counts change as feeds update and publishers change access.
- Live local server smoke test: all required endpoints plus auth/bookmarks/admin protections, 401/403/404/409/422 handling and CORS headers. `/health` on 2026-12-26 reported 1,957 articles, 74 events, 1,237 `articles_with_content`, the OpenRouter provider configured with no errors, and 0 missing embeddings. Live-search smoke: an entity query with no local coverage (Aryna Sabalenka) fetched 25 fresh articles from Bing News and Google News (stored under disabled `live_search` sources, bringing the archive to 1,957), extracted 2 of them and returned ranked results with `live_search_used=true`; the Harry Brook query was already covered locally and ranked actual Harry Brook reports first.
- Browser check of the running UI: Overview, Explore (search from the hero bar, live-search button, `with_content` filter), Global, India, Event Clusters, Event detail, Coverage Comparison, AI Analysis (including Latest AI coverage), Trending, Bookmarks, Settings, 404 page, dark/light theme persistence, account registration, bookmark add/remove; zero browser console errors on the checked pages. Article cards and the AI brief modal label publisher RSS bodies (`From publisher's RSS feed`, `Feed article text`) separately from page-extracted text (`From the article page`, `Publicly extracted text preview`), and briefs never return the full stored body.
- OpenRouter cloud LLM is active with `AI_PROVIDER=openrouter` and `AI_MODEL=nvidia/nemotron-3.5-super-vl:free` (OpenRouter reports `provider=Nvidia`, price 0). Live checks returned sectioned event syntheses with `ai:openrouter:nvidia/nemotron-3.5-super-vl:free`: event 1 (5/5 cited reports with full article text) produced `WHAT HAPPENED` / `WHERE REPORTS AGREE` / `WHERE THEY DIFFER` / `CONTEXT` / `WHAT REMAINS UNCLEAR` and surfaced the Guardian-vs-Al Jazeera/Economic Times difference over whether Trump had committed to sign the export-controls bill; event 10 used 7/7 full-text reports. Article 492 (476 extracted words) returned a `WHAT HAPPENED` / `WHY IT MATTERS` / `WHAT REMAINS UNCLEAR` brief in 2.5s with `content_basis: "extracted_article_text"`, `content_status: "extracted"` and an 898-character attributed preview (never the full body). Hidden reasoning is disabled for this model because with reasoning enabled it consumed the whole token budget; responses cut off by the token limit are rejected and fall back. `/health` shows the cloud provider configured and no provider errors. No local LLM is configured or used.
- Feed-body provenance migration: feed-body rows previously stored under `content_status="extracted"` were re-labelled `feed_content` in the local database (108 rows at the time of migration; 114 feed-body rows exist now including newer collections). New code writes `feed_content` directly at collection time, and the feed-body caveat says the text came from the publisher's own RSS feed rather than the article page.

Not performed here (needs your accounts/secrets): actual deployment to Supabase/Render/Vercel, execution of `migrations/001_initial_schema.sql` against a live Supabase project, and the scheduled GitHub Actions run.

---

## Limitations & responsible use

- **Mixed grounding, not universal full text.** Analysis uses headlines, publisher feed summaries and stored article text where available: publisher-supplied RSS bodies (`feed_content`) or capped text extracted from public article pages (`extracted`). Some publishers block extraction (`robots.txt` or HTTP 403) or have paywalls/slow pages and may only provide RSS summaries. Event syntheses expose `full_text_sources` / `sources.length`, and article briefs expose `content_basis` and `content_status`, so the UI states how many reports had article text and where it came from. Even stored bodies are capped (16,000 chars) and AI prompts receive a shorter section-aware excerpt; citation and conflict detection can still miss details that appear only in inaccessible bodies.
- **Live global discovery depends on public search feeds and is headline-level for Google News.** Bing News and Google News RSS availability, redirect formats and rate limits can change at any time; when they fail, `/search` returns local results with `live_search_used=false` and a note. Google News links point at `news.google.com` redirects rather than the publisher, so those records remain headline-only; only direct publisher URLs (mostly Bing News) are politely enriched. Live-search hits are cached in memory per process for 10 minutes, so other workers or a restart may fetch them again.
- **Event clustering is statistical.** Some genuine events may not cluster when publishers use very different wording, and threshold tuning is a trade-off between precision and recall. Only clusters with 2+ articles from 2+ publishers are shown as events.
- **Local NER is heuristic.** Without spaCy, entity extraction uses a gazetteer plus capitalized-phrase rules; unusual names or headline capitalization can produce imperfect entities. Event summaries list only entities found in the reports.
- **Lightweight embeddings are lexical-semantic.** Hashing word 1–2 grams with synonym expansion is fast and free-tier friendly, but less capable than a transformer model. Switch to `sentence_transformers` on a larger machine for better semantic recall.
- **Unavailable publishers are not covered.** Reuters, AP and The Indian Express are not collected automatically; the app says so wherever coverage is described. No scraping bypass is implemented.
- **No bias scores.** The comparison page highlights differences in wording and reported details; it deliberately does not rate bias or decide which account is true.
- **AI can be wrong.** Read outputs as aids, check cited publishers, and verify with original sources. The UI repeats this disclaimer.
- **Cloud LLM depends on third-party quotas and keys.** OpenRouter free models have request/day limits and can be rate-limited or unavailable; provider errors (401/402/429/timeouts) are shown in `/health`, AI Analysis and Settings, and summaries fall back to local extractive output. OpenRouter bills paid models, and Ollama Cloud has no free tier (HTTP 402 without credits). Caches are in memory per backend process and are lost on restart; on Render free tier the backend sleeps after inactivity, so caches start cold.
- **Scheduled collection depends on free-tier uptime and GitHub cron reliability.** If the backend is asleep or the workflow is delayed, the latest collection timestamp shows the gap.
- **Public page extraction is best-effort and publisher-dependent.** The extractor identifies itself, respects `robots.txt`/`Crawl-delay`, rate-limits per host, bounds time/size, rejects paywall/bot markers and never spoofs browsers or bypasses access controls. Publishers can block it at any time; failures are recorded and shown by status, and the feed summary (plus any publisher-supplied RSS body) is kept. Extraction runs as part of scheduled collection, so slow publishers add latency (bounded by timeouts and batch limits); tune `CONTENT_MAX_ARTICLES_PER_RUN`, `CONTENT_TIMEOUT_SECONDS` or set `CONTENT_ENRICHMENT_ENABLED=false` if needed. Stored text is attributed as `extracted` (public page) or `feed_content` (publisher RSS body) so neither is misrepresented. Review publisher terms before commercial use.
- **Rate limiter is per-instance and in-memory.** It is a basic abuse guard, not a distributed edge limiter.
- **Auth is minimal.** PBKDF2-HMAC-SHA256 password hashing, JWT bearer tokens, no email verification/password reset/refresh-token rotation. Use a unique password; not intended for sensitive data.
- **`002_pgvector_optional.sql` is not wired into queries.** It only provisions optional infrastructure; semantic search currently runs in Python over JSON embeddings.

---

## License & content

No license file is included; treat the code as a personal/educational project and review publisher terms before public or commercial use. NewsScope AI stores metadata, headlines, links, permitted RSS summaries, publisher-supplied RSS article bodies and capped text extracted politely from public article pages where allowed; the API exposes only short attributed previews, and every article links readers to the original publisher.
