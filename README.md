# NewsScope AI

**See the complete picture.**

NewsScope AI is a full-stack AI news intelligence platform that collects reporting from international and Indian publishers via public RSS feeds (including dedicated AI, technology, sports, defence and Indian election/state-politics section feeds) and public news-search RSS feeds, groups reports about the same real-world event, compares how different newsrooms covered it, and makes the archive searchable in plain language. Every article card links to the original publisher.

It is built to be honest by design: it never fabricates articles, never reproduces full paywalled content, respects `robots.txt` and publisher access controls when extracting public article text, labels publisher-supplied RSS article bodies separately from page-extracted text, never labels a publisher as biased, and never pretends an unavailable publisher is connected.

**Live deployment:** frontend — [newsscope-ai.vercel.app](https://newsscope-ai.vercel.app) · backend API — [newsscope-ai-backend.vercel.app](https://newsscope-ai-backend.vercel.app) ([`/health`](https://newsscope-ai-backend.vercel.app/health), [`/docs`](https://newsscope-ai-backend.vercel.app/docs)) · database — Neon PostgreSQL provisioned through the Vercel Marketplace.

---

## What it does

- **News collection & article-text enrichment** — concurrent RSS collection from **25 active publishers across 57 verified feeds** (main news feeds plus dedicated AI, technology, business, science, cricket, sports, defence and Indian election/state sections such as BBC technology/cricket, The Guardian AI/cricket, OpenAI News, Google AI Blog, Hugging Face Blog, TechCrunch AI, The Verge AI, Ars Technica AI, MIT Technology Review AI, ESPNcricinfo, Breaking Defense, Defense News, The War Zone, Naval News, Livefist Defence, LiveMint elections & politics, The Hindu elections and five state feeds), with retries, timeouts, per-feed caps, sponsored-link filtering, URL/title/content normalization and deduplication. When a publisher supplies a rich article body in its own feed (`content:encoded` / `content`), it is stored as publisher-provided text (`content_status="feed_content"`). For newly collected reports without such a body, the backend politely fetches the linked public article page (declared bot user-agent, `robots.txt` respected, per-host rate limit, bounded timeout/size, no paywall/login/bot-challenge bypass) to extract capped article text (`content_status="extracted"`) for richer embeddings, search and AI grounding. When a publisher blocks access, the RSS summary is kept and the failure is recorded honestly. Three publishers without accessible feeds (Reuters, AP, The Indian Express) are shown transparently as unavailable.
- **Live global news discovery** — public search feeds from **Bing News and Google News** extend coverage beyond the configured publishers. When a query has fewer than 8 exact local hits (for example a person or topic outside the top-stories feeds) or when the user clicks **Search live web**, `GET /search` searches both providers concurrently, keeps stories that meaningfully match the query's terms, stores new direct publisher links as articles under disabled `live_search` sources, politely extracts their public pages (up to 6 per query) and embeds them immediately. Google News links remain headline-only records pointing at Google News because its RSS does not expose the publisher URL; they are never described as full-text articles. Query results are cached for 10 minutes; `force_live=true` bypasses the cache and `live=false` disables discovery for a request.
- **Explore News** — hybrid search blending semantic similarity and keyword relevance (52% / 48%), with exact-phrase and full-query-term coverage boosts so entity queries such as “Harry Brook” rank real Harry Brook coverage above partial matches like “Harry Potter”. Pure semantic and keyword modes, publisher/category/region/date/**full-text-only** filters, and per-result score breakdowns. Headlines, publisher summaries, publisher RSS bodies and page-extracted text all contribute to matches and embeddings.
- **AI-focused coverage** — a dedicated `Artificial Intelligence` category, classifies AI labs, models, chips and policy stories, and the AI Analysis page includes a **Latest AI news & research coverage** panel fed by the dedicated AI sources (OpenAI, Google AI, Hugging Face, TechCrunch AI, The Verge AI, Ars Technica AI, MIT Technology Review AI, The Guardian AI and more).
- **Defence & Indian election politics coverage** — a dedicated `Defence` category (procurement, platforms, budgets, exercises and defence industry) fed by Breaking Defense, Defense News, The War Zone, Naval News and Livefist Defence, plus Indian election and state-level politics coverage through LiveMint Elections & Politics, The Hindu's elections and Tamil Nadu/Kerala/Karnataka/Andhra Pradesh/Telangana feeds, NDTV India news, Times of India India news and Hindustan Times elections, with an expanded Indian-politics keyword set (lok sabha, vidhan sabha, bypolls, chief ministers, parties and alliances).
- **Event clusters** — agglomerative cosine clustering with a 72-hour window, named-entity overlap, centroid validation and a two-publisher minimum. Syndicated copies stay attached to their original instead of becoming fake events.
- **Coverage comparison** — for each corroborated event: who covered it, shared claims, single-publisher claims, differing accounts (conflicting numbers/negations), distinctive framing keywords, common topics, publication timeline and entities. It never rates or labels publishers.
- **AI analysis** — detailed cited event synthesis and article briefs grounded in headlines, publisher summaries, publisher-provided RSS article bodies and publicly extracted article text where available, rendered as distinct editorial sections in the UI. Event syntheses are sectioned (`WHAT HAPPENED`, `WHERE REPORTS AGREE`, `WHERE THEY DIFFER`, `CONTEXT`, `WHAT REMAINS UNCLEAR`, 450–600 words); article briefs use `BOTTOM LINE`, `WHAT HAPPENED`, `KEY DETAILS`, `WHY IT MATTERS`, `WHAT REMAINS UNCLEAR` (300–400 words) and report `content_basis` plus `content_status` so RSS-feed bodies and page-extracted text are labelled distinctly. Works with no API key using local extractive summarization; a cloud LLM (OpenRouter, OpenAI, OpenAI-compatible, or Gemini) can be enabled server-side with automatic fallback and in-memory result caching.
- **AI Assisted News (live internet search)** — a dedicated `/ai-news` panel that gives the configured OpenRouter model (`nvidia/nemotron-3.5-super-vl:free`) real internet access through OpenRouter's **Web Search plugin** (`plugins: [{"id": "web", "max_results": 3–10, "search_prompt": …}]`). Nemotron searches the live web, reads the returned pages/excerpts and writes its own cited briefing (`BOTTOM LINE`, `LATEST DEVELOPMENTS`, `WHY IT MATTERS`, `WHAT REMAINS UNCLEAR`) rendered as editorial sections with clickable inline citations and publisher source cards. It is deliberately separate from the NewsScope archive: it never reads the local database, never falls back to a fabricated answer, and surfaces configuration or provider errors (HTTP 503/502) instead. Inline markdown links are kept clickable only when they match a URL actually returned by the web search plugin (unverified model-written URLs are reduced to plain text), source cards list the cited web results (or all safe search results when no inline links are present), and URLs/snippets are sanitized and bounded. Identical queries are cached in memory for 5 minutes; the UI states the model, shows `ONLINE`/internet-access status, and discloses that OpenRouter bills each web search to credits (Exa is the search backend for Nemotron) even on `:free` model slugs.
- **Trending topics** — entity- and keyword-aware ranking over 24h/48h/3d/7d windows, weighted by volume, publisher breadth and recency, with generic headline vocabulary filtered out.
- **Accounts & bookmarks** — email/password registration, JWT sessions and private bookmarks. Reading, search, clusters and comparisons need no account.
- **Operations dashboard** — live backend health (including how many articles have full article text), embedding engine status, source status table and admin actions (collect / backfill article text / reprocess) protected by an API key.
- **UI** — React + Vite + Tailwind with a **Modern Glass** editorial design adapted from the selected Stitch screen *BBC News Front Page (Modern Glass)* (project *BBC News Design System*): a cool `#eef1f6` canvas with a 48px grid and fixed blurred gradient orbs, frosted sticky header and pill navigation with red active pills, a red frosted top-story bar, a 12-column bento front page (frosted glass lead story, latest-news desk, compact cards, quick reads, yellow/orange cross-promo cards, dark frosted personalisation band), solid editorial article cards and pill actions. Typography is Plus Jakarta Sans for headlines/UI, Inter for body copy and JetBrains Mono for metadata. A light theme is the default with a designed dark workspace (`#070d1b` canvas, dark glass surfaces) opt-in, plus a responsive mobile drawer. All existing data hooks, actions, search, account flows and test contracts are preserved. Opening or reloading the app triggers a cooldown-guarded background feed refresh (`POST /feed/refresh`); when the sweep finishes, every mounted view reloads and shows the newly collected articles. Overview and AI Analysis also expose manual **Refresh** buttons.

---

## Architecture

```
                    ┌──────────────────────────────┐
                    │   GitHub Actions (every 30m) │
                    │  POST /admin/collect + key   │
                    └──────────────┬───────────────┘
                                   │
  Public RSS feeds (57) ──► FastAPI backend (Vercel function) ──► Neon PostgreSQL
  25 publishers + AI/tech/    │  collectors → normalize → dedupe      (or Supabase / SQLite locally)
  sport/defence/election      │  polite text enrichment → embeddings
  page extraction; live       │  clustering → summaries → comparison
  Bing/Google News discovery  │  search / events / trending / admin / refresh
  OpenRouter web search       │  AI web news (live, cited, no archive fallback)
                              ▼
                    React + Vite SPA (Vercel free)
                    Overview · Explore · Global · India · Events
                    Comparison · AI Analysis · AI Assisted News · Trending · Bookmarks · Settings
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
│   │   │                        # analytics, auth, bookmarks, refresh, ai_news, admin
│   │   ├── collectors/          # registry, RSS collector, polite article-text
│   │   │                        # extractor, collection service + CLI
│   │   ├── core/                # settings, logging, security, rate limiter
│   │   ├── database/            # engine/session, source seeding
│   │   ├── models/              # SQLAlchemy models
│   │   ├── processing/          # text, classifier, entities, embeddings, dedup,
│   │   │                        # clustering, trending, summarizer, comparison
│   │   ├── schemas/             # Pydantic request/response models
│   │   ├── services/            # search, live global discovery, analytics, AI provider,
│   │   │                        # AI web news search, refresh
│   │   └── main.py              # app factory, middleware, /, /health
│   ├── migrations/
│   │   ├── 001_initial_schema.sql   # PostgreSQL/Supabase schema + indexes
│   │   ├── 002_pgvector_optional.sql# optional, not yet read by the app
│   │   └── 003_article_content_enrichment.sql # content status/error columns
│   ├── api/index.py             # Vercel serverless entry point (exports FastAPI `app`)
│   ├── vercel.json              # Vercel rewrites + function duration
│   ├── .vercelignore
│   ├── tests/                   # 98 pytest tests
│   ├── requirements.txt
│   ├── requirements-ai.txt      # optional sentence-transformers + torch
│   ├── .env.example
│   └── pytest.ini
├── frontend/
│   ├── src/
│   │   ├── components/          # ArticleCard, EventCard, Layout, modals, ...
│   │   ├── context/             # Theme, Toast, Auth, Refresh
│   │   ├── hooks/               # useApi
│   │   ├── pages/               # one file per navigation page
│   │   ├── services/api.js      # Axios client, retry, error normalization
│   │   ├── test/                # 62 Vitest tests
│   │   └── utils/               # formatters, constants, brief parsing, refresh event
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
| Breaking Defense | Global | RSS | Active | Defence news, procurement and policy feed |
| Defense News | Global | RSS | Active | Defence industry and military news feed |
| The War Zone | Global | RSS | Active | Defence platforms, operations and technology feed |
| Naval News | Global | RSS | Active | Naval defence and warship news feed |
| NDTV | India | RSS (4 feeds) | Active | Top stories, gadgets, sports and India news feeds |
| India Today | India | RSS (2 feeds) | Active | Home and additional news feed |
| The Hindu | India | RSS (9 feeds) | Active | National, technology, sport, elections and Tamil Nadu/Kerala/Karnataka/Andhra Pradesh/Telangana state feeds |
| Times of India | India | RSS (3 feeds) | Active | Top stories, India news and additional news feed |
| Hindustan Times | India | RSS (5 feeds) | Active | India news, cricket, technology, business and elections feeds |
| The Economic Times | India | RSS (2 feeds) | Active | Top stories and tech feeds |
| LiveMint | India | RSS (2 feeds) | Active | Elections and politics feeds |
| Livefist Defence | India | RSS | Active | Indian defence forces, procurement and industry feed |
| Reuters | Global | Authorized API | **Unavailable** | Public RSS endpoint returned HTTP 404. Requires a licensed API; not scraped. |
| Associated Press | Global | Authorized API | **Unavailable** | Public feed returned HTTP 403. Requires an AP Content API license; not scraped. |
| The Indian Express | India | Authorized API | **Unavailable** | Public feeds returned HTTP 403 in our collection environment. Requires an authorized feed/API; not scraped. |

That is **28 publishers: 25 active across 57 verified feed URLs, plus 3 shown transparently as unavailable** (see `backend/app/collectors/registry.py`). Live global discovery through Bing News and Google News is separate and creates disabled `integration_type="live_search"` sources on demand; it is not counted as a configured publisher.

The three unavailable publishers are seeded as `enabled=false`, `status="unavailable"`, with the reason stored in `sources.notes` and shown in the UI. `app/collectors/authorized_api.py` is a credential-gated adapter stub for when an agreement exists (`REUTERS_API_KEY`, `AP_API_KEY`, `INDIAN_EXPRESS_API_KEY`); it never fakes data.

**What is stored:** metadata, headlines, links, permitted RSS summaries (trimmed to 1,200 characters), publisher-provided RSS article bodies when the feed supplies them (`content:encoded` / `content`, stored as `feed_content`, capped at 60,000 chars), and capped text extracted politely from linked public article pages where the publisher allows it (`extracted`, `articles.content`, up to 60,000 chars), plus extraction status/error metadata, timestamps, embeddings and derived analysis.

Page extraction identifies itself with a declared bot user-agent, checks `robots.txt`, waits between requests to the same host, bounds timeouts and response sizes, and never bypasses paywalls, logins or bot challenges. Pages that are blocked, paywalled, too short or mismatched are recorded with a status (`robots_blocked`, `http_error`, `fetch_error`, `unsupported_content`, `no_content`, `unsafe_url`) and keep only their feed summary. Stored body text is honestly attributed: `content_status="feed_content"` means the publisher supplied it in its own RSS feed, while `content_status="extracted"` means it was extracted from the linked public article page. Both count as available article text for embeddings, search, `with_content` and AI grounding. The API never returns the full stored body; it exposes a short attributed preview (`content_excerpt`, max 4,000 chars), word count and coverage flags. Public coverage varies by publisher and can change at any time.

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

Collection enriches up to `CONTENT_MAX_ARTICLES_PER_RUN` (default 240) recent articles that do not already have stored text from public article pages when `CONTENT_ENRICHMENT_ENABLED=true` (default), re-embeds the articles that gained text, then deduplicates and clusters. Publisher-supplied RSS bodies are stored even when page extraction is disabled. To backfill older stored articles without waiting for the next scheduled sweep:

```powershell
# Target specific publishers and skip feed collection; up to 240 pages in one polite batch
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
# Backend (98 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend (58 tests + production build)
cd ..\frontend
npm test
npm run build
```

Backend tests cover RSS parsing (including sponsored-link rejection and publisher `content:encoded` bodies), normalization, URL/text dedupe, polite content extraction (robots.txt allow/disallow/error handling, redirects, unsafe hosts, size/time limits, per-host rate limiting and crawl delay, paywall/short/mismatched text rejection, status persistence and retry cooldown), feed-body provenance (`feed_content` vs `extracted`, short previews, feed-body caveats), live global discovery (Bing News + Google News parsing, filtering, caching, disabled live sources, enrichment cap and failure handling), embeddings and hybrid/semantic/keyword search over full article text (including exact-phrase/entity ranking and `with_content`), clustering validity and cluster references, comparison/summary logic, content-grounded AI prompts and cache invalidation, provider-error fallback, AI Assisted News (OpenRouter `web` plugin request payload and headers, annotation parsing, cited-source filtering and dedupe, unsafe/invented link handling, markdown cleanup, TTL cache, 503 for unconfigured/non-OpenRouter providers, 502 on provider errors/truncation, input validation, snippet bounds and API key non-leakage), on-demand feed refresh (background sweep, status polling, cooldown enforcement and failure reporting), trending, AI entity/trending coverage, auth/bookmarks, API endpoints, error handling, CORS, unavailable feeds, pagination and real DB insertion/retrieval. Tests are offline (`httpx.MockTransport`, fake extractors, mocked live feeds and a mocked refresh worker) and set `CONTENT_ENRICHMENT_ENABLED=false` in `tests/conftest.py`. Frontend tests cover API client behavior (retries, params, errors, auth headers, long admin timeouts, refresh endpoints, non-retried paid AI web search), formatters, brief section parsing (including `LATEST DEVELOPMENTS`/`TOP STORIES` and bare labels), safe rich-text markdown link rendering, the `RefreshProvider` mount/poll/refetch flow, components, article-text provenance indicators, `ArticleBriefModal` content basis and feed-vs-page labels, live-search UI, the AI Assisted News page (status/unavailable states, suggestion-driven search, cited briefing and source cards, error state, no fallback), page data flows and routing.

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
| `AI_NEWS_WEB_SEARCH_ENABLED`, `AI_NEWS_DEFAULT_MAX_RESULTS`, `AI_NEWS_MAX_RESULTS` | `true` / `8` / `10` | Live internet-search panel (`/ai/news/*`); requires `AI_PROVIDER=openrouter`, an OpenRouter key and the `web` plugin. Requests are validated to 3–10 results |
| `AI_NEWS_MAX_TOKENS`, `AI_NEWS_TIMEOUT_SECONDS`, `AI_NEWS_CACHE_TTL_SECONDS` | `1800` / `120` / `300` | Token budget, upstream timeout and in-memory cache TTL for web-grounded news briefings; truncated completions are rejected. Each uncached search incurs OpenRouter's web-search fee |
| `CONTENT_ENRICHMENT_ENABLED` | `true` | Politely fetch linked public article pages to add capped article text for embeddings/search/AI; set `false` to skip page fetching (publisher RSS bodies are still stored) |
| `CONTENT_MAX_ARTICLES_PER_RUN` | `240` | Max pages attempted per collection/reprocess/backfill run |
| `CONTENT_MAX_AGE_HOURS` | `168` | Only recent articles are auto-enriched (`0` disables the age limit for manual backfill) |
| `CONTENT_RETRY_FAILED_HOURS` | `12` | Failed pages are skipped for this cooldown unless forced |
| `CONTENT_TIMEOUT_SECONDS` | `20` | Per-request timeout (robots.txt and page downloads) |
| `CONTENT_REQUEST_DELAY_SECONDS` | `0.8` | Minimum gap between requests to the same host (robots `Crawl-delay` wins when larger, capped at 10s) |
| `CONTENT_MAX_WORKERS` | `8` | Concurrent page fetches across different hosts |
| `CONTENT_MAX_CHARS` | `60000` | Cap on stored article text (`extracted` or `feed_content`) |
| `CONTENT_MIN_CHARS` | `250` | Minimum accepted extracted page text after validation |
| `CONTENT_MAX_RESPONSE_BYTES` | `12000000` | Max page response size before giving up (`unsupported_content`) |
| `REFRESH_COOLDOWN_SECONDS` | `900` | Minimum gap between on-demand `/feed/refresh` sweeps triggered by browser loads/reloads or the Refresh buttons; `0` disables the cooldown |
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
| `GET` | `/ai/news/status` | Whether live internet-backed news search is available: `available`, `provider`, `model`, `web_access`, `web_search_engine`, `reason`, `default_max_results`, `max_results`, `cache_ttl_seconds` |
| `POST` | `/ai/news/search` | Body `{ "query": "…" (2–300 chars), "max_results": 3–10 (optional) }`. Runs an OpenRouter web search for the configured model and returns `answer`, `sources[]` (`title`, `url`, `domain`, `snippet`), `generated_by`, `web_access`, `web_search_engine`, `caveats`, `cached`, `took_ms`, `searched_at`. 503 when OpenRouter is not configured/selected or the feature is disabled; 502 on provider errors or truncated output. Never reads the archive and never fabricates a fallback answer |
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
| `POST` | `/feed/refresh` | Public, cooldown-guarded trigger that starts a background collection sweep so opening/reloading the app fetches the latest articles. Returns immediately with `status` = `started`, `running` or `fresh` plus the last result summary |
| `GET` | `/feed/refresh/status` | Current background refresh state (`idle`, `running`, `completed`, `failed`), timestamps, last result counts and `cooldown_remaining_seconds` |
| `POST` | `/admin/collect` | Collect and process feeds; optional `{ "source_slugs": [...] }` (`X-Admin-Key`) |
| `POST` | `/admin/reprocess` | Re-embed, flag near-duplicates and rebuild clusters; optional `{ "enrich_content": true }` first backfills public article text (`X-Admin-Key`) |

`/health` reports `dependencies.database` counts (`articles`, `events`, `sources`, `articles_with_content`) alongside embedding and AI provider status.

Errors use `{ "detail": "..." }`. Validation errors return 422; not found 404; unauthorized 401; wrong admin key 403; duplicate registration 409; rate limit 429 with `Retry-After`; unavailable live web search 503; upstream AI-provider failure 502. Request processing time is exposed as `X-Process-Time`.

---

## How the intelligence works

1. **Collection & normalization** — each RSS entry (main feed plus verified section feeds per publisher) is parsed with feedparser, URLs are canonicalized (tracking parameters stripped), sponsored/redirect links are rejected, titles/summaries are cleaned, HTML is stripped, and articles are classified into categories (including dedicated `Artificial Intelligence` and `Defence` categories, plus Indian election/state-politics keywords) with an entity-aware keyword classifier. Canonical URL is unique; title/content hashes are indexed. When a feed publishes rich body text (`content:encoded` / `content`), it is kept as `feed_content` (capped at 60,000 chars) and never labelled as page extraction.
2. **Deduplication** — exact URL/title/content repeats are skipped at insert. Near-duplicates across publishers are flagged with cosine similarity and attached to the original report instead of creating new events.
3. **Public article-text enrichment** — after feed collection (or via backfill/admin), up to `CONTENT_MAX_ARTICLES_PER_RUN` recent articles without stored text are fetched politely from their linked public pages. `robots.txt` is checked first and cached per origin; redirects to private/local addresses are refused, requests wait between hits to the same host (honouring `Crawl-delay` up to 10s), and time/size limits apply. `trafilatura` with a BeautifulSoup fallback extracts the body; paywall/bot markers, too-short text, headline mismatch and bodies that add nothing beyond the feed summary are rejected. Accepted text is capped (`CONTENT_MAX_CHARS`), stored in `articles.content` with `content_status`, `content_fetched_at` and `content_error`, and every attempt is timestamped so failures wait out `CONTENT_RETRY_FAILED_HOURS`. Full bodies are never returned by the API — only a ≤4,000-character attributed `content_excerpt`.
4. **Embeddings** — `lightweight` mode hashes word 1–2 grams into 384 dimensions with synonym expansion and L2 normalization. `sentence_transformers` mode loads `all-MiniLM-L6-v2`, caches it, and falls back to lightweight hashing with a visible `load_error` if the dependency or model is unavailable. Embeddings are stored as JSON lists on `articles.embedding`. The embedded text is headline + publisher summary + meaningful article text (`extracted` or `feed_content`, up to 2,400 chars when it adds content beyond the summary); articles that gain text are re-embedded immediately.
5. **Semantic search** — candidate articles (up to `SEARCH_MAX_CANDIDATES`) are scored by cosine similarity to the query embedding and by keyword overlap; hybrid mode blends semantic 52% / keyword 48%, with exact-phrase and full-query-term coverage boosts plus partial-match penalties so entity queries rank on-topic reporting first. Keyword matching and the `q` filter cover headlines, publisher summaries and stored article text (`extracted` and `feed_content`), with body-only matches weighted lower so they still surface. `with_content=true` restricts results to reports with available article text.
6. **Live global discovery** — when exact local hits are fewer than 8 (or the user asks for live search), `/search` queries public RSS endpoints from **Bing News** and **Google News** in parallel, keeps meaningfully matching stories, stores new direct-link publisher articles under disabled `live_search` sources, politely enriches up to 6 direct publisher pages, embeds them and retries the search. Google News redirect links do not expose a publisher URL, so those records stay headline-only. Discovered sources are hidden from `/sources` unless `include_discovered=true`; raw provider payloads are never exposed. Results are cached per normalized query for 10 minutes.
7. **Event clustering** — recent non-duplicate articles are grouped with agglomerative clustering (cosine, average linkage, distance threshold 0.42). Groups are validated by publication-time spread (72h window), shared entities, centroid similarity, and a minimum of 2 articles from 2 publishers. In lightweight hashing mode an additional token-overlap gate reduces false joins. Duplicates attach to the same event as their original.
8. **Comparison** — sentences from member headlines and stored article text are clustered by token overlap to find shared claims and single-publisher claims; numeric and negation differences are surfaced as “where accounts differ”. Distinctive terms are computed per publisher relative to the rest of the cluster. Output includes a disclaimer and source links; it makes no bias judgment.
9. **Summarization** — the local extractive summarizer builds cited event syntheses and article briefs from collected headlines, publisher summaries and stored article text, preferring full article text (`extracted` or `feed_content`) over summaries when available; each point carries its publisher and link. When an AI provider is configured, event prompts use sectioned report material (article text labelled by provenance, publisher summary, headline) and ask for a 450–600 word synthesis sectioned into `WHAT HAPPENED`, `WHERE REPORTS AGREE`, `WHERE THEY DIFFER`, `CONTEXT` and `WHAT REMAINS UNCLEAR`; article briefs ask for `BOTTOM LINE`, `WHAT HAPPENED`, `KEY DETAILS`, `WHY IT MATTERS` and `WHAT REMAINS UNCLEAR` (300–400 words). Prompts see up to 4,000 characters per event report (40,000 total) or 14,000 characters for a single article, restrict the model to supplied material, require uncertainty and conflicting reports to be preserved, and fall back to local output on any error. Outputs are labelled `local_extractive` or `ai:<provider>:<model>`; briefs also return `content_basis` and `content_status`, and caveats distinguish publisher RSS bodies from page-extracted text. AI results are cached in memory for one hour (keyed by the member reports/article content provenance and provider configuration, cache schema v7); fallback results are cached for two minutes. The UI parses labeled output into distinct sections (`BriefSections`) and falls back to plain serif paragraphs for unlabeled local summaries.
10. **AI-assisted live web news** — `POST /ai/news/search` (OpenRouter only) sends the configured model a date-aware system prompt, the user's news question and OpenRouter's `web` plugin (`id: "web"`, `max_results`, `search_prompt`), which runs a live third-party web search (Exa for Nemotron and other non-native models). The model is instructed to treat web results as untrusted data, cite every factual sentence with inline markdown links to the publisher domain, and return `BOTTOM LINE`, `LATEST DEVELOPMENTS`, `WHY IT MATTERS` and `WHAT REMAINS UNCLEAR` in 350–500 words. The service strips any stray `SOURCES` block, removes inline markdown links that do not match a URL returned in the plugin's `url_citation` annotations (leaving the label as plain text), converts annotations into safe, deduplicated, bounded source cards (`http(s)` only; snippets cleaned and capped), prefers sources the briefing actually cites, and rejects truncated (`finish_reason: "length"`) or empty completions. Results carry `generated_by: "ai:<provider>:<model>"`, a clear caveat that they are not grounded in the NewsScope archive, and are cached in memory per query/result-count/model for `AI_NEWS_CACHE_TTL_SECONDS`. The frontend renders sections via `BriefSections` with a safe React-only `RichText` renderer (no `dangerouslySetInnerHTML`; inline links open in new tabs with `rel="noopener noreferrer"`). If the plugin returns no annotations, no links are shown and the UI warns that the briefing has no extractable sources.
11. **Trending** — entities and a curated set of evergreen keywords are scored across the selected window by article count, publisher breadth and recency, with generic headline words filtered out and token variants collapsed; entity extraction also sees stored article text when available.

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

### Deployed architecture (Vercel frontend + Vercel backend + Neon)

The live site uses two Vercel projects linked to this GitHub repository with **Root Directory** set to `frontend` and `backend`:

| Project | Root Directory | Production URL | Purpose |
| --- | --- | --- | --- |
| `newsscope-ai` | `frontend` | https://newsscope-ai.vercel.app | Vite SPA (static build, `VITE_API_URL=https://newsscope-ai-backend.vercel.app`) |
| `newsscope-ai-backend` | `backend` | https://newsscope-ai-backend.vercel.app | FastAPI served as a Python serverless function (`backend/api/index.py`; every path is rewritten to it with `maxDuration: 300` in `backend/vercel.json`) |

- **Database:** Neon PostgreSQL (free plan) installed from the Vercel Marketplace and connected to the backend project, which injects `DATABASE_URL` into Production and Preview. Tables are created on cold start by `AUTO_CREATE_TABLES=true` and sources are seeded by `SEED_SOURCES_ON_STARTUP=true`; the archive was copied from the local SQLite database.
- **Backend environment variables (Vercel → `newsscope-ai-backend`):** `DATABASE_URL` (from Neon), `ENVIRONMENT=production`, `LOG_LEVEL=INFO`, `CORS_ORIGINS=https://newsscope-ai.vercel.app,https://newsscope-ai-parthsingh1234-wqs-projects.vercel.app,http://localhost:5173`, `ADMIN_API_KEY`, `JWT_SECRET`, `EMBEDDING_MODE=lightweight`, `RATE_LIMIT_REQUESTS=240`, `RATE_LIMIT_WINDOW_SECONDS=60`, `AI_PROVIDER=openrouter`, `AI_BASE_URL=https://openrouter.ai/api/v1`, `AI_MODEL=nvidia/nemotron-3.5-super-vl:free`, `AI_API_KEY`, `AI_TIMEOUT_SECONDS=90`, `AUTO_CREATE_TABLES=true`, `SEED_SOURCES_ON_STARTUP=true`, `CONTENT_ENRICHMENT_ENABLED=true`. Secrets live only in Vercel; `backend/.env` stays local.
- **Frontend environment variables (Vercel → `newsscope-ai`):** `VITE_API_URL=https://newsscope-ai-backend.vercel.app` for Production and Preview. Vite inlines this at build time, so redeploy after changing it.
- **Collection on serverless:** Vercel functions do not keep an in-process background refresh thread alive reliably, so scheduled collection is driven by the GitHub Actions workflow (`POST /admin/collect` with `X-Admin-Key`, sized to fit the 300s function budget) using the repository secrets `BACKEND_URL=https://newsscope-ai-backend.vercel.app` and `ADMIN_API_KEY`. Pushes to `main` auto-deploy both projects from their Root Directories.
- **Manual redeploy:** `cd backend && npx vercel --prod`, then `cd frontend && npx vercel --prod` (the linked `.vercel/` folders are gitignored).
- **Local SQLite → Neon copy:** the archive (`sources`, `articles`, `events`, `event_articles`) was exported from `backend/newsscope.db` through SQLAlchemy so JSON columns (`tags`, `embedding`) and timestamps kept their types; sequences were reset afterwards.

The sections below document the manual/dashboard setup and the Supabase + Render alternative, which remains fully supported.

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
- [ ] `GET /sources/status` shows 25 active / 3 unavailable configured sources (plus any disabled live-search sources) and a recent collection time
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

Nemotron 3.5 Super VL is a reasoning model. Left on, hidden reasoning consumed the entire token budget (2,000 tokens, empty answer) in testing, so `openrouter` requests send `reasoning: {"enabled": false}`: article briefs and event syntheses then finish in a few seconds (about 170 tokens for an event synthesis). The summarizer also uses generous token limits (1,800 for article briefs, 2,600 for event syntheses) and rejects responses cut off by the token limit so a partial summary never reaches the UI. Results are cached in memory for one hour. Free OpenRouter models have request/rate limits — when a request fails or times out, `/health`, AI Analysis and Settings show the provider's error and summaries fall back to `local_extractive`. Keys stay server-side and are never sent to the browser.

### AI Assisted News: giving Nemotron internet access

The **AI Assisted News** panel (nav item `/ai-news`) is separate from the archive-grounded briefs above. It uses the same OpenRouter key and model, but adds OpenRouter's [Web Search plugin](https://openrouter.ai/docs/guides/features/plugins/web-search) to the request so the model gets live internet results and returns `url_citation` annotations:

```jsonc
"plugins": [{ "id": "web", "max_results": 8, "search_prompt": "…prefer recent reporting, cite every fact with markdown links…" }]
```

- **Real web access, no local fallback.** For Nemotron (a non-native-search model) OpenRouter runs the search with Exa and passes the results/excerpts to the model. If OpenRouter is not selected/configured or the feature is disabled, `GET /ai/news/status` reports `available: false` with a reason and `POST /ai/news/search` returns **503** without calling out; provider errors or truncated answers return **502**. The panel shows the error; it never substitutes archive text or a fabricated briefing.
- **Costs.** The token price of `nvidia/nemotron-3.5-super-vl:free` is $0, but **OpenRouter bills each web search to your OpenRouter credits** (about **$0.007 per search** for Exa, covering up to 10 results at the time of writing — check OpenRouter's pricing). Cached repeats within `AI_NEWS_CACHE_TTL_SECONDS` (default 300s) and identical re-renders do not start a new search. The frontend never auto-retries the paid `POST /ai/news/search`. The UI states this cost on the panel and beside the result.
- **Citations are constrained.** Only annotated `http(s)` search-result URLs become clickable inline links; any URL the model wrote from memory is left as plain text, and source cards are filtered to cited annotated results (with a fallback to all safe annotated results if the model omitted inline links). If there are no annotations, no links are shown and the UI warns about it. Snippets are trimmed and markdown markers removed; full search-result content is never returned.
- **Tuning.** `AI_NEWS_WEB_SEARCH_ENABLED=true`, `AI_NEWS_DEFAULT_MAX_RESULTS=8` (UI offers 5/8/10 within `AI_NEWS_MAX_RESULTS=10`), `AI_NEWS_MAX_TOKENS=1800` (observed output is ~390 words / ~700 tokens; 900 tokens truncated the answer in testing), `AI_NEWS_TIMEOUT_SECONDS=120`, `AI_NEWS_CACHE_TTL_SECONDS=300`. The panel is OpenRouter-only by design (other providers have no equivalent plugin wired here).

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

- Backend: **98/98 pytest tests pass** (offline; content extraction, live feeds, refresh worker, OpenRouter web search and AI providers mocked, and `CONTENT_ENRICHMENT_ENABLED=false` in tests).
- Frontend: **62/62 Vitest tests pass**; production build succeeds (`vite build`, code-split chunks).
- **Live Vercel + Neon deployment on 2026-12-30:** frontend **https://newsscope-ai.vercel.app** (Vercel project `newsscope-ai`, Root Directory `frontend`, `VITE_API_URL=https://newsscope-ai-backend.vercel.app`) and backend **https://newsscope-ai-backend.vercel.app** (Vercel project `newsscope-ai-backend`, Root Directory `backend`, FastAPI exported from `backend/api/index.py`, all paths rewritten to the function, `maxDuration: 300`) backed by **Neon PostgreSQL** provisioned from the Vercel Marketplace and populated from the local SQLite archive. Live checks: `GET /health` → `200` (`status: ok`, `environment: production`, **5,765 articles, 228 events, 107 sources, 4,094 with stored article text** after the first scheduled collection on Vercel), `GET /analytics`, `/articles`, `/articles/1`, `/search?q=india`, `/trending`, `/events`, `/sources/status`, `/ai/news/status` → `200`; CORS preflight and GET from `https://newsscope-ai.vercel.app` return `Access-Control-Allow-Origin: https://newsscope-ai.vercel.app`; `POST /auth/register` → `201`, `POST /bookmarks` → `201`, `GET /bookmarks` → `200`, `DELETE /bookmarks/1` → `200`, `GET /auth/me` → `200` (persisted in Neon); `GET /articles/1/summary` (OpenRouter article brief) → `200` in 9.5s; `POST /ai/news/search` → `200` in 20.2s with 3 cited web sources; `POST /admin/collect` for `hindustan-times` → `200` in 53.0s (4 new articles inserted, 12 pages extracted); a dispatched **Scheduled news collection** GitHub Actions run completed successfully against the Vercel backend (`200`, **25/25 sources succeeded**, 1,646 articles fetched, 35 new articles inserted, 134.0s collection / 220s workflow). CI (`ci.yml`) passes after adding `pythonpath = .` to `backend/pytest.ini` so plain `pytest` can import the app package. Headless Chromium CDP verification against the production URL at 1440×900 and 390×844 covered `/`, `/explore?q=india`, `/ai-news`, `/events`, event detail, comparison, `/comparison`, `/ai-analysis`, `/global`, `/india`, `/trending`, `/settings`, `/bookmarks`, the 404 route and dark mode: **zero horizontal overflow, zero console errors and zero page errors**, with real archive stories, clusters, trending topics and analytics charts rendered. Both projects are linked to the GitHub repository with Root Directories set so pushes to `main` auto-deploy; GitHub Actions secrets `BACKEND_URL` and `ADMIN_API_KEY` were configured for the 30-minute scheduled collection.
- **Modern Glass redesign verification on 2026-12-29:** the selected Stitch screen (`BBC News Front Page (Modern Glass)`, screen `node_14038040463035659414`, project `12981867452108968071`) was downloaded with `npx @google/stitch` (reference markup and rendered preview kept under `stitch-export/`) and its visual system was applied to the NewsScope AI frontend: `tailwind.config.js` tokens (canvas/ink/red ramps, display/body/mono fonts, radii, glass shadows, live-pulse keyframes), `index.css` component classes (`.card`, `.card-solid`, `.card-strong`, `.glass-dark-card`, `.btn*`, `.pill*`, `.input`, `.chip`, `.story-kicker*`), a rebuilt `Layout.jsx` (frosted sticky header, red "News" brand block + wordmark, pill nav with 11 items, edition select, circular search/theme buttons, Sign in pill, expandable search panel, glass mobile drawer, footer status) and `OverviewPage.jsx` (red top-story bar, Top Stories header, 12-column bento, Quick Read strip, Around the world & India with yellow/orange promo cards, dark bookmarks/AI band, event clusters, trending/analytics rail, data-desk charts). Shared components (`PageHeader`, `SearchBar`, `ArticleCard`, `EventCard`, `Badges`, `BriefSections`, `AuthModal`, `ArticleBriefModal`, states, pagination) and every page (`Explore`, `AI Assisted News`, `AI Analysis`, `Coverage Comparison`, `Event Clusters`, `Event Detail`, `Global News`, `Indian News`, `Trending`, `Bookmarks`, `Settings`, `404`, toasts) were restyled while preserving every existing route, action and test contract. Verification: **frontend 59/59 Vitest tests pass** and `vite build` succeeds (81.47 kB CSS / 297 kB main JS, code-split chunks); **backend 98/98 pytest tests pass**; headless Chromium CDP checks at **1440×900** and **390×844** covered `/`, `/explore?q=india`, `/global`, `/india`, `/events`, `/events/:id`, `/comparison`, `/comparison/:id`, `/ai-analysis`, `/ai-news`, `/trending`, `/settings`, `/bookmarks`, the 404 route, the mobile drawer, and dark mode on home, Explore and AI Assisted News. Results: **zero horizontal overflow** at both widths, **zero console or page errors**, zero document scroll width beyond the viewport (`1440`/`390`), computed `h1` font family `"Plus Jakarta Sans", Inter, …`, header `backdrop-filter: blur(24px)`, `.card` background `rgba(255, 255, 255, 0.6)`, and glass box-shadows resolving to their intended navy/near-black tokens in both themes (a Tailwind color-vs-boxShadow `glass` name collision was found and fixed). Screenshots and the JSON report are in the temporary `newsscope-verify/` folder (`glass-desktop-*.png`, `glass-mobile-*.png`, `glass-report.json`).
- **AI brief dark-mode readability & model-label polish on 2026-12-29:** fixed the invalid Tailwind opacity token (`dark:bg-slate-900/92`) that left the AI article brief dialog with a white background and light text in dark mode — the dialog now uses `bg-slate-900/95` (computed `rgba(15, 23, 42, 0.95)`), brief body copy uses `slate-100`/white on dark surfaces, and `ArticleBriefModal` renders through a React portal so the `z-50` dialog and its close button sit above the sticky `z-40` header when the content is tall. Replaced reader-facing raw OpenRouter model/generator identifiers (`nvidia/nemotron-3.5-super-vl:free`, `ai:openrouter:…`) with the friendly label **NVIDIA Nemotron 3.5** via `formatModelName` in the AI brief modal, AI Assisted News status/result, AI Analysis engine status and event synthesis, Event Detail synthesis and Settings; API payloads and backend configuration keep the raw slug. Frontend tests are **62/62** (`formatModelName` unit test added, AI News assertions updated) and `vite build` succeeds; live headless Chromium checks in dark mode confirmed the fixed modal background/text contrast, the close button and publisher header above the page header, no raw `nemotron-3.5`/`:free` string in the modal or AI Analysis pages, and zero horizontal overflow or console/page errors across the full route suite.
- **Analytics timeout & battery/power-saver resilience on 2026-12-30:** the Overview “Could not load analytics — The request timed out” failure on battery power was traced to two compounding causes: a full collection sweep started automatically by the browser on every page load/reload competing for the same CPU, network and SQLite database that the dashboard requests need, and a home page that hid every story and event behind `/analytics`. Fixes: (1) `RefreshContext` skips the automatic on-load sweep when the Battery Status API reports the device is unplugged (manual Refresh buttons still trigger it), and delays the automatic sweep by 2.5s so the first dashboard reads get a head start; (2) default on-load refresh cooldown raised **120s → 900s** (`REFRESH_COOLDOWN_SECONDS`) since a sweep takes minutes and the scheduled 30-minute collection already keeps coverage fresh; (3) SQLite connections now use a 30s busy timeout so dashboard reads wait for in-flight refresh writes instead of failing; (4) `/analytics` and `/trending` run lightweight queries (truncated `title` + `summary`/`content` columns for entity extraction with SQL-side dedupe; joined lightweight trending columns) instead of loading full article bodies; (5) frontend timeouts raised (60s default, 90s for `/analytics` and `/trending`) with retries for `502/503/504` gateway cold starts (up to 2) and network/timeout GETs (1); (6) `OverviewPage` renders top stories, quick reads and event clusters independently of `/analytics`, shows a compact “Dashboard analytics are still waking up” notice with a `Retry analytics` button when analytics fails, and renders analytics-only panels only when data arrives. Verification: frontend **62/62 Vitest tests** (new `api` timeout/retry test, Overview analytics-timeout regression test, and RefreshProvider battery test) and `vite build` succeed; backend **98/98 pytest tests** pass. Live headless Chromium with a mocked battery (`charging: false`) and `/analytics` forced to `503` showed 0 automatic `POST /feed/refresh` calls, 9 story cards and event clusters still visible, the compact amber notice with `Retry analytics`, and full recovery (data desk + “By the numbers” panels, no notice) after retrying with `200`, in dark mode with zero horizontal overflow, console errors or page errors.
- **AI Assisted News verification on 2026-12-28:** `GET /ai/news/status` on the running local server reported `available: true`, `provider: "openrouter"`, `model: "nvidia/nemotron-3.5-super-vl:free"`, `web_search_engine: "OpenRouter Web Search"`, `default_max_results: 8`. Live `POST /ai/news/search` calls to OpenRouter's web plugin returned real cited briefings: “latest defence news in India this week” in **23.5s** (cold; 3,427-character answer, 7 developments, citations to 6 web sources — thehindu.com, livemint.com, timesofindia.indiatimes.com, etnownews.com, pib.gov.in, gmteight.com) and the identical cached call returned in **0.04s** with `cached: true`; “Artificial intelligence regulation news” in **19.3s** (8 developments, 3 cited sources, 14 inline citation links); “Indian elections and state politics” in **14.7s** (4,119-character answer, 8 developments, 8 inline citation links, 4 cited sources). Headless Chromium CDP checks at **1440×900** and **390×844** confirmed the nav item and active state, `Live web search is on`/`ONLINE` status, model + cost disclosure, loading state (`Nemotron is searching the live web…`), all four briefing sections (`BOTTOM LINE` 19px, others 17.5px IBM Plex Serif), bullet lists, safe `_blank`/`noopener noreferrer` inline links and source cards, caveat text, `Cached` chip on repeats, dark theme, mobile drawer entry and **zero horizontal overflow / zero console or page errors** on the panel at both sizes (screenshots under `newsscope-verify/`). Backend tests mock OpenRouter and assert the `web` plugin payload (`id`, `max_results`, `search_prompt`), headers, annotation parsing/dedupe/citation filtering, fabricated-link stripping, snippet bounds/cleanup, TTL cache, 503/502 errors, truncation rejection, input validation and API-key non-leakage; frontend tests cover the page, API client, rich-text renderer and section parsing.
- Real collection against live feeds on **2026-12-26 (earlier run, before the defence/election expansion)**: **19/19 active publishers succeeded** across 41 configured feed URLs, the 3 unavailable publishers stayed clearly marked, and **356 new articles were inserted** while 858 feed duplicates were skipped (64s total). **322 articles were published on 2026-12-26 IST** (since 00:00 IST), of which **113 have stored article text** (110 politely page-extracted, 3 publisher-supplied RSS bodies). The archive now holds **1,957 articles, 1,237 with stored article text (1,123 page-extracted + 114 publisher RSS bodies), 74 event clusters and 0 missing embeddings**: 1,885 articles belong to configured publishers and 72 are live-search records discovered on demand (17 live-search articles have article text; the youngest of which were extracted on 2026-12-26). Extraction by configured publisher (page-extracted + feed bodies / total): The Hindu 235/256, BBC News 167/229, The Guardian 134+30/194, Hindustan Times 149/184, The Economic Times 132+9/162, India Today 126/159, Al Jazeera 61/76, OpenAI News 38/50, TechCrunch 20/21, Hugging Face Blog 16/50, Google AI Blog 14/20, CNN 6/26, Times of India 11/164, NDTV 0+29/157, Sky News 0/36, ESPNcricinfo 0/54, The Verge 0+16/16, Ars Technica 0+20/20 and MIT Technology Review 0+10/10. The remaining reports honestly stay on RSS summaries: Times of India returned HTTP 403 (113), NDTV/ESPNcricinfo/Sky News block crawler access via `robots.txt` (202), CNN pages time out or are too short (19), and some recent reports have not been attempted yet. In the 2026-12-26 run, enrichment attempted 160 pages: 110 extracted, 33 `robots_blocked`, 16 `http_error` (HTTP 403) and 1 `no_content`. Counts change as feeds update and publishers change access.
- Defence & Indian-election expansion run on **2026-12-26 (later run)**: **24/24 active publishers succeeded** across 55 configured feed URLs (the 3 unavailable publishers stayed clearly marked) and **620 new articles were inserted**. The five new defence publishers contributed 74 articles (Breaking Defense 15, Defense News 10, The War Zone 29, Naval News 10, Livefist Defence 10; 49 with publisher-supplied feed bodies), The Hindu's elections + five state feeds contributed 245, and the archive now holds **2,659 articles, 114 event clusters and 0 missing embeddings**, with 23 articles classified `Defence` and 399 `Politics`. Larger text limits verified live: RSS summaries up to 1,199 chars (1,200 cap), stored bodies up to 60,000 chars, API previews up to 4,000 chars. Live OpenRouter checks with the new prompts returned a **238-word** sectioned article brief (defence budget story, `ai:openrouter:nvidia/nemotron-3.5-super-vl:free`) and a **538-word** cited event synthesis (4/4 full-text sources). Also fixed a latent bug where clearing an embedding after a feed-body upgrade stored JSON `null` instead of SQL NULL, which broke clustering (`ValueError: inhomogeneous shape`); the column now uses `JSON(none_as_null=True)`, the two affected local rows were repaired, and a regression test covers the upgrade path.
- Refresh-on-load, richer content & detailed AI run on **2026-12-28**: `POST /feed/refresh` (wired to browser load/reload and the manual Refresh buttons) started background sweeps that checked **25/25 active publishers across 57 configured feeds** (0 failed) while the 3 unavailable publishers stayed marked unavailable. The first sweep inserted **903 new articles** (1,659 fetched, 141.5s); a real browser reload then showed `Fetching latest stories…`, completed a second sweep (18 new, 159.8s) and automatically refetched the mounted views; a third sweep added 14 more (135.5s). Repeat calls inside the 120s cooldown returned `fresh` without launching another sweep. `POST /admin/reprocess` with `enrich_content: true` attempted 240 pages (173 extracted, 41 `http_error`, 23 `robots_blocked`, 3 `no_content`), embedded 2,000 articles and rebuilt **140 event clusters** from 3,056 candidates (422 articles clustered, 1 duplicate attached); later sweeps brought the total to 142. Final archive after the sweeps: **3,597 articles**, **2,197 with ≥200 characters of stored text** (1,944 with ≥1,000; max 22,701), **142 event clusters**, **29 `Defence`** and **657 `Politics`** stories, and 70 from the new LiveMint feeds. Live AI checks with the expanded prompts returned `BOTTOM LINE` / `WHAT HAPPENED` / `KEY DETAILS` / `WHY IT MATTERS` / `WHAT REMAINS UNCLEAR` for article 3455 (503 extracted words, 7.5s) and article 3498 (publisher RSS body, 7.3s), and a five-section synthesis for event 106 (17 reports, 14 with full text) in 10.7s — all labelled `ai:openrouter:nvidia/nemotron-3.5-super-vl:free`.
- Live local server smoke test: all required endpoints plus auth/bookmarks/admin protections, 401/403/404/409/422 handling and CORS headers. `/health` on 2026-12-26 reported 1,957 articles, 74 events, 1,237 `articles_with_content`, the OpenRouter provider configured with no errors, and 0 missing embeddings. Live-search smoke: an entity query with no local coverage (Aryna Sabalenka) fetched 25 fresh articles from Bing News and Google News (stored under disabled `live_search` sources, bringing the archive to 1,957), extracted 2 of them and returned ranked results with `live_search_used=true`; the Harry Brook query was already covered locally and ranked actual Harry Brook reports first.
- Browser check of the running UI: Overview, Explore (search from the hero bar, live-search button, `with_content` filter), Global, India, Event Clusters, Event detail, Coverage Comparison, AI Analysis (including Latest AI coverage), Trending, Bookmarks, Settings, 404 page, dark/light theme persistence, account registration, bookmark add/remove; zero browser console errors on the checked pages. Article cards and the AI brief modal label publisher RSS bodies (`From publisher's RSS feed`, `Feed article text`) separately from page-extracted text (`From the article page`, `Publicly extracted text preview`), and briefs never return the full stored body.
- Responsive & refresh-flow browser verification on **2026-12-28**: headless Chromium at 390×844 (mobile) and 1440×900 (desktop) plus the in-app browser confirmed the editorial light theme (default) and dark toggle, zero page-level horizontal overflow on Overview, Explore (searching `defence` and filtering to the `Defence` category), India, AI Analysis and the article brief modal, and zero console errors. DOM/screenshot checks showed 30px lead and 22px card headlines on mobile, 42px lead on desktop, a 24px modal title, 19px `BOTTOM LINE` and 16.5px serif brief sections, a full-width 390px bottom-sheet brief modal with internal scrolling on mobile, and five structured event-synthesis sections at 17.5px serif (24–26px headings) on desktop and mobile. The in-app reload check recorded `POST /feed/refresh` → repeated `GET /feed/refresh/status` → automatic `/analytics`, `/events`, `/articles`, `/trending` and `/sources/status` refetches once the sweep completed; LiveMint appears in the India page copy and `Defence` in Explore's category list.
- OpenRouter cloud LLM is active with `AI_PROVIDER=openrouter` and `AI_MODEL=nvidia/nemotron-3.5-super-vl:free` (OpenRouter reports `provider=Nvidia`, price 0). Live checks returned sectioned event syntheses with `ai:openrouter:nvidia/nemotron-3.5-super-vl:free`: event 1 (5/5 cited reports with full article text) produced `WHAT HAPPENED` / `WHERE REPORTS AGREE` / `WHERE THEY DIFFER` / `CONTEXT` / `WHAT REMAINS UNCLEAR` and surfaced the Guardian-vs-Al Jazeera/Economic Times difference over whether Trump had committed to sign the export-controls bill; event 10 used 7/7 full-text reports. Article 492 (476 extracted words) returned a `WHAT HAPPENED` / `WHY IT MATTERS` / `WHAT REMAINS UNCLEAR` brief in 2.5s with `content_basis: "extracted_article_text"`, `content_status: "extracted"` and an 898-character attributed preview (never the full body). Hidden reasoning is disabled for this model because with reasoning enabled it consumed the whole token budget; responses cut off by the token limit are rejected and fall back. `/health` shows the cloud provider configured and no provider errors. No local LLM is configured or used.
- Feed-body provenance migration: feed-body rows previously stored under `content_status="extracted"` were re-labelled `feed_content` in the local database (108 rows at the time of migration; 114 feed-body rows exist now including newer collections). New code writes `feed_content` directly at collection time, and the feed-body caveat says the text came from the publisher's own RSS feed rather than the article page.

Not performed here (needs your accounts/secrets): actual deployment to Supabase/Render/Vercel, execution of `migrations/001_initial_schema.sql` against a live Supabase project, and the scheduled GitHub Actions run.

---

## Limitations & responsible use

- **Mixed grounding, not universal full text.** Analysis uses headlines, publisher feed summaries and stored article text where available: publisher-supplied RSS bodies (`feed_content`) or capped text extracted from public article pages (`extracted`). Some publishers block extraction (`robots.txt` or HTTP 403) or have paywalls/slow pages and may only provide RSS summaries. Event syntheses expose `full_text_sources` / `sources.length`, and article briefs expose `content_basis` and `content_status`, so the UI states how many reports had article text and where it came from. Even stored bodies are capped (60,000 chars) and AI prompts receive a shorter section-aware excerpt; citation and conflict detection can still miss details that appear only in inaccessible bodies.
- **Live global discovery depends on public search feeds and is headline-level for Google News.** Bing News and Google News RSS availability, redirect formats and rate limits can change at any time; when they fail, `/search` returns local results with `live_search_used=false` and a note. Google News links point at `news.google.com` redirects rather than the publisher, so those records remain headline-only; only direct publisher URLs (mostly Bing News) are politely enriched. Live-search hits are cached in memory per process for 10 minutes, so other workers or a restart may fetch them again.
- **Event clustering is statistical.** Some genuine events may not cluster when publishers use very different wording, and threshold tuning is a trade-off between precision and recall. Only clusters with 2+ articles from 2+ publishers are shown as events.
- **Local NER is heuristic.** Without spaCy, entity extraction uses a gazetteer plus capitalized-phrase rules; unusual names or headline capitalization can produce imperfect entities. Event summaries list only entities found in the reports.
- **Lightweight embeddings are lexical-semantic.** Hashing word 1–2 grams with synonym expansion is fast and free-tier friendly, but less capable than a transformer model. Switch to `sentence_transformers` on a larger machine for better semantic recall.
- **Unavailable publishers are not covered.** Reuters, AP and The Indian Express are not collected automatically; the app says so wherever coverage is described. No scraping bypass is implemented.
- **No bias scores.** The comparison page highlights differences in wording and reported details; it deliberately does not rate bias or decide which account is true.
- **AI can be wrong.** Read outputs as aids, check cited publishers, and verify with original sources. The UI repeats this disclaimer.
- **Cloud LLM depends on third-party quotas and keys.** OpenRouter free models have request/day limits and can be rate-limited or unavailable; provider errors (401/402/429/timeouts) are shown in `/health`, AI Analysis and Settings, and summaries fall back to local extractive output. OpenRouter bills paid models, and Ollama Cloud has no free tier (HTTP 402 without credits). Caches are in memory per backend process and are lost on restart; on Render free tier the backend sleeps after inactivity, so caches start cold.
- **AI Assisted News depends on third-party web search and model compliance.** OpenRouter's web plugin (Exa for Nemotron) decides which pages are searched and returned; coverage can be incomplete, paywalled, stale or wrong, and the model can misread or omit citations. The panel strips inline URLs that are not in the search annotations and caps/dedupes source cards, but it cannot verify that every sentence is supported by the cited page — follow the links before relying on a briefing. Web search availability, result counts and Exa pricing (~$0.007 per uncached search, billed to OpenRouter credits even when the model slug ends in `:free`) are controlled by OpenRouter and can change; the panel is unavailable (503) unless `AI_PROVIDER=openrouter` with a valid key. Caches are per-process and in memory.
- **Scheduled collection depends on free-tier uptime and GitHub cron reliability.** If the backend is asleep or the workflow is delayed, the latest collection timestamp shows the gap.
- **Public page extraction is best-effort and publisher-dependent.** The extractor identifies itself, respects `robots.txt`/`Crawl-delay`, rate-limits per host, bounds time/size, rejects paywall/bot markers and never spoofs browsers or bypasses access controls. Publishers can block it at any time; failures are recorded and shown by status, and the feed summary (plus any publisher-supplied RSS body) is kept. Extraction runs as part of scheduled collection, so slow publishers add latency (bounded by timeouts and batch limits); tune `CONTENT_MAX_ARTICLES_PER_RUN`, `CONTENT_TIMEOUT_SECONDS` or set `CONTENT_ENRICHMENT_ENABLED=false` if needed. Stored text is attributed as `extracted` (public page) or `feed_content` (publisher RSS body) so neither is misrepresented. Review publisher terms before commercial use.
- **Rate limiter is per-instance and in-memory.** It is a basic abuse guard, not a distributed edge limiter.
- **Auth is minimal.** PBKDF2-HMAC-SHA256 password hashing, JWT bearer tokens, no email verification/password reset/refresh-token rotation. Use a unique password; not intended for sensitive data.
- **`002_pgvector_optional.sql` is not wired into queries.** It only provisions optional infrastructure; semantic search currently runs in Python over JSON embeddings.

---

## License & content

No license file is included; treat the code as a personal/educational project and review publisher terms before public or commercial use. NewsScope AI stores metadata, headlines, links, permitted RSS summaries, publisher-supplied RSS article bodies and capped text extracted politely from public article pages where allowed; the API exposes only short attributed previews, and every article links readers to the original publisher.
