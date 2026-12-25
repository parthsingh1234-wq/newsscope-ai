# NewsScope AI

**See the complete picture.**

NewsScope AI is a full-stack AI news intelligence platform that collects headlines from international and Indian publishers via public RSS feeds, groups reports about the same real-world event, compares how different newsrooms covered it, and makes the archive searchable in plain language. Every article card links to the original publisher.

It is built to be honest by design: it never fabricates articles, never reproduces full paywalled content, never labels a publisher as biased, and never pretends an unavailable publisher is connected.

---

## What it does

- **News collection** — concurrent RSS collection from 11 verified feeds (5 international, 6 Indian) with retries, timeouts, per-feed caps, URL/title/content normalization and deduplication. Three publishers without accessible feeds (Reuters, AP, The Indian Express) are shown transparently as unavailable.
- **Explore News** — hybrid search combining semantic similarity (60%) and keyword relevance (40%), with pure semantic and keyword modes, publisher/category/region/date filters and per-result score breakdowns.
- **Event clusters** — agglomerative cosine clustering with a 72-hour window, named-entity overlap, centroid validation and a two-publisher minimum. Syndicated copies stay attached to their original instead of becoming fake events.
- **Coverage comparison** — for each corroborated event: who covered it, shared claims, single-publisher claims, differing accounts (conflicting numbers/negations), distinctive framing keywords, common topics, publication timeline and entities. It never rates or labels publishers.
- **AI analysis** — cited event synthesis and article briefs. Works with no API key using local extractive summarization; a cloud LLM (OpenRouter, OpenAI, OpenAI-compatible, or Gemini) can be enabled server-side with automatic fallback and in-memory result caching.
- **Trending topics** — entity- and keyword-aware ranking over 24h/48h/3d/7d windows, weighted by volume, publisher breadth and recency, with generic headline vocabulary filtered out.
- **Accounts & bookmarks** — email/password registration, JWT sessions and private bookmarks. Reading, search, clusters and comparisons need no account.
- **Operations dashboard** — live backend health, embedding engine status, source status table and admin actions (collect / reprocess) protected by an API key.
- **UI** — React + Vite + Tailwind, light/dark mode (dark by default), responsive mobile drawer and desktop layout, deep-navy/charcoal surfaces with blue accents.

---

## Architecture

```
                    ┌──────────────────────────────┐
                    │   GitHub Actions (every 30m) │
                    │  POST /admin/collect + key   │
                    └──────────────┬───────────────┘
                                   │
  Public RSS feeds (11) ──► FastAPI backend (Render free) ──► Supabase PostgreSQL
  BBC, CNN, Sky, Guardian,   │  collectors → normalize → dedupe      (or SQLite locally)
  Al Jazeera, NDTV, India    │  embeddings → clustering → summaries
  Today, The Hindu, TOI,     │  search / events / comparison / trending
  HT, Economic Times         │  auth / bookmarks / admin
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
│   │   ├── collectors/          # registry, RSS collector, authorized API stub,
│   │   │                        # collection service + CLI
│   │   ├── core/                # settings, logging, security, rate limiter
│   │   ├── database/            # engine/session, source seeding
│   │   ├── models/              # SQLAlchemy models
│   │   ├── processing/          # text, classifier, entities, embeddings, dedup,
│   │   │                        # clustering, trending, summarizer, comparison
│   │   ├── schemas/             # Pydantic request/response models
│   │   ├── services/            # search, analytics, optional AI provider
│   │   └── main.py              # app factory, middleware, /, /health
│   ├── migrations/
│   │   ├── 001_initial_schema.sql   # PostgreSQL/Supabase schema + indexes
│   │   └── 002_pgvector_optional.sql# optional, not yet read by the app
│   ├── tests/                   # 51 pytest tests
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
│   │   ├── test/                # 36 Vitest tests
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
| BBC News | Global | RSS | Active | `feeds.bbci.co.uk/news/rss.xml` |
| CNN | Global | RSS | Active | `rss.cnn.com/rss/edition_world.rss` |
| Sky News | Global | RSS | Active | `feeds.skynews.com/feeds/rss/home.xml` |
| The Guardian | Global | RSS | Active | World feed |
| Al Jazeera | Global | RSS | Active | All-news feed |
| Reuters | Global | Authorized API | **Unavailable** | Public RSS endpoint returned HTTP 404. Requires a licensed API; not scraped. |
| Associated Press | Global | Authorized API | **Unavailable** | Public feed returned HTTP 403. Requires an AP Content API license; not scraped. |
| NDTV | India | RSS | Active | Feedburner top stories |
| India Today | India | RSS | Active | Home feed |
| The Hindu | India | RSS | Active | National feed |
| Times of India | India | RSS | Active | Top stories feed |
| Hindustan Times | India | RSS | Active | India news feed |
| The Economic Times | India | RSS | Active | Top stories feed |
| The Indian Express | India | Authorized API | **Unavailable** | Public feeds returned HTTP 403 in our collection environment. Requires an authorized feed/API; not scraped. |

The three unavailable publishers are seeded as `enabled=false`, `status="unavailable"`, with the reason stored in `sources.notes` and shown in the UI. `app/collectors/authorized_api.py` is a credential-gated adapter stub for when an agreement exists (`REUTERS_API_KEY`, `AP_API_KEY`, `INDIAN_EXPRESS_API_KEY`); it never fakes data.

**What is stored:** only metadata, headlines, links, permitted RSS summaries (trimmed to 480 characters), timestamps, embeddings and derived analysis. Full article bodies are not scraped or stored (`articles.content` stays empty).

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
# Backend (51 tests)
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend (36 tests + production build)
cd ..\frontend
npm test
npm run build
```

Backend tests cover RSS parsing, normalization, URL/text dedupe, embeddings and hybrid/semantic search, clustering validity and cluster references, comparison/summary logic, trending, auth/bookmarks, API endpoints, error handling, CORS, unavailable feeds, pagination and real DB insertion/retrieval. Frontend tests cover API client behavior (retries, params, errors, auth headers), formatters, components, page data flows and routing.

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
| `GET` | `/articles` | Filter by `region`, `category`, `source`, `q`, `hours`, `include_duplicates`; sort/paginate |
| `GET` | `/articles/{id}` | Single article with source |
| `GET` | `/articles/{id}/summary` | Local (or configured LLM) cited brief with entities |
| `GET` | `/search?q=` | Hybrid/semantic/keyword search with filters, threshold and score breakdown |
| `GET` | `/events` | Event clusters with filters, sort (`publishers`, `reports`, `recent`) and pagination |
| `GET` | `/events/{id}` | Cluster detail, member reports and cited synthesis |
| `GET` | `/events/{id}/comparison` | Cross-media comparison (shared/exclusive/differing claims, framing, timeline) |
| `GET` | `/trending` | Trending topics for `window_hours` (1–168) |
| `GET` | `/sources` | Publisher registry |
| `GET` | `/sources/status` | Collection status summary and per-source health |
| `GET` | `/analytics` | Article/event/source totals, daily volume, categories, top entities |
| `POST` | `/auth/register` | Create account, returns JWT + user (409 on duplicate email) |
| `POST` | `/auth/login` | Sign in, returns JWT + user |
| `GET` | `/auth/me` | Current user (Bearer token) |
| `POST` | `/bookmarks` | Save bookmark `{ "article_id": id }` (Bearer token) |
| `GET` | `/bookmarks` | List current user's bookmarks (Bearer token) |
| `DELETE` | `/bookmarks/{article_id}` | Remove bookmark (Bearer token) |
| `POST` | `/admin/collect` | Collect and process feeds; optional `{ "source_slugs": [...] }` (`X-Admin-Key`) |
| `POST` | `/admin/reprocess` | Re-embed, flag near-duplicates and rebuild clusters (`X-Admin-Key`) |

Errors use `{ "detail": "..." }`. Validation errors return 422; not found 404; unauthorized 401; wrong admin key 403; duplicate registration 409; rate limit 429 with `Retry-After`. Request processing time is exposed as `X-Process-Time`.

---

## How the intelligence works

1. **Collection & normalization** — each RSS entry is parsed with feedparser, URLs are canonicalized (tracking parameters stripped), titles/summaries are cleaned, HTML is stripped, and articles are classified into categories with an entity-aware keyword classifier. Canonical URL is unique; title/content hashes are indexed.
2. **Deduplication** — exact URL/title/content repeats are skipped at insert. Near-duplicates across publishers are flagged with cosine similarity and attached to the original report instead of creating new events.
3. **Embeddings** — `lightweight` mode hashes word 1–2 grams into 384 dimensions with synonym expansion and L2 normalization. `sentence_transformers` mode loads `all-MiniLM-L6-v2`, caches it, and falls back to lightweight hashing with a visible `load_error` if the dependency or model is unavailable. Embeddings are stored as JSON lists on `articles.embedding`.
4. **Semantic search** — candidate articles (up to `SEARCH_MAX_CANDIDATES`) are scored by cosine similarity to the query embedding and by keyword overlap; hybrid mode blends semantic 60% / keyword 40%, with a configurable minimum relevance threshold and graceful keyword fallback if embeddings are missing.
5. **Event clustering** — recent non-duplicate articles are grouped with agglomerative clustering (cosine, average linkage, distance threshold 0.42). Groups are validated by publication-time spread (72h window), shared entities, centroid similarity, and a minimum of 2 articles from 2 publishers. In lightweight hashing mode an additional token-overlap gate reduces false joins. Duplicates attach to the same event as their original.
6. **Comparison** — sentences from member headlines/summaries are clustered by token overlap to find shared claims and single-publisher claims; numeric and negation differences are surfaced as “where accounts differ”. Distinctive terms are computed per publisher relative to the rest of the cluster. Output includes a disclaimer and source links; it makes no bias judgment.
7. **Summarization** — local extractive summarizer builds cited event syntheses and article briefs strictly from collected headlines/summaries; each point carries its publisher and link. When an AI provider is configured, prompts restrict the model to the supplied reports, require uncertainty and conflicting reports to be preserved, and fall back to local output on any error. Outputs are labelled `local_extractive` or `ai:<provider>:<model>`. AI results are cached in memory for one hour (keyed by the member reports and provider configuration); fallback results are cached for two minutes.
8. **Trending** — entities and a curated set of evergreen keywords are scored across the selected window by article count, publisher breadth and recency, with generic headline words filtered out and token variants collapsed.

---

## Database

Seven tables: `sources`, `articles`, `events`, `event_articles`, `users`, `bookmarks`, `search_history` — with foreign keys, cascade rules, unique constraints (`articles.canonical_url`, `event_articles(event_id, article_id)`, unique `event_articles.article_id`, `bookmarks(user_id, article_id)`, unique source name/slug and user email) and indexes for common filters/sorts.

- **Local:** SQLite file created automatically.
- **Production (Supabase):** run [`backend/migrations/001_initial_schema.sql`](backend/migrations/001_initial_schema.sql) in the Supabase SQL editor. It is idempotent and includes `updated_at` triggers. Alternatively leave `AUTO_CREATE_TABLES=true` and let SQLAlchemy create the tables on first boot (the migration is still recommended so indexes/constraints/triggers are explicit).
- **pgvector:** [`backend/migrations/002_pgvector_optional.sql`](backend/migrations/002_pgvector_optional.sql) enables the `vector` extension and adds a nullable `embedding_vec vector(384)` column with an HNSW cosine index. **It is optional infrastructure only** — the current backend computes similarity in Python from `articles.embedding` and does not read or populate `embedding_vec`.

Connection notes: the backend accepts `postgres://` or `postgresql://` and converts them to `postgresql+psycopg://`. Automatic psycopg prepared statements are disabled so Supabase's transaction pooler (port 6543) and session pooler/direct connections both work. Include `?sslmode=require` in the URL. Use the connection string from Supabase → Connect; if your host is IPv4-only, use the pooler hostname.

---

## Free-tier deployment

The repository ships working configs for Supabase (database), Render (backend), Vercel (frontend) and GitHub Actions (scheduled collection). You need accounts on those services; no cloud deployment was performed as part of building this repo.

### Step 1 — Supabase (Postgres)

1. Create a free Supabase project.
2. In **SQL Editor**, run `backend/migrations/001_initial_schema.sql` (and optionally `002_pgvector_optional.sql`).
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
- [ ] `GET /sources/status` shows 11 active / 3 unavailable sources and a recent collection time
- [ ] `GET /articles?page=1` returns real articles; `/events` has valid clusters when stories overlap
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

Nemotron 3.5 Super VL is a reasoning model. Left on, hidden reasoning consumed the entire token budget (2,000 tokens, empty answer) in testing, so `openrouter` requests send `reasoning: {"enabled": false}`: article briefs and event syntheses then finish in a few seconds (about 170 tokens for an event synthesis). The summarizer also uses generous token limits (700 for article briefs, 900 for event syntheses) and rejects responses cut off by the token limit so a partial summary never reaches the UI. Results are cached in memory for one hour. Free OpenRouter models have request/rate limits — when a request fails or times out, `/health`, AI Analysis and Settings show the provider's error and summaries fall back to `local_extractive`. Keys stay server-side and are never sent to the browser.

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

- Backend: **51/51 pytest tests pass**.
- Frontend: **36/36 Vitest tests pass**; production build succeeds (`vite build`, code-split chunks).
- Real collection against live feeds: 360 articles stored across 11 active publishers and 3 events clustered, with 0 missing embeddings at the time of testing; counts change as feeds update.
- Live local server smoke test: all required endpoints plus auth/bookmarks/admin protections, 401/403/404/409/422 handling and CORS headers.
- Browser check of the running UI: Overview, Explore (search from the hero bar), Global, India, Event Clusters, Event detail, Coverage Comparison, AI Analysis, Trending, Bookmarks, Settings, 404 page, dark/light theme persistence, account registration, bookmark add/remove.
- OpenRouter cloud LLM is active with `AI_PROVIDER=openrouter` and `AI_MODEL=nvidia/nemotron-3.5-super-vl:free` (OpenRouter reports `provider=Nvidia`, price 0). Live results: all three event syntheses generated with `ai:openrouter:nvidia/nemotron-3.5-super-vl:free` in 3.3–6.8s (cached repeat 18ms), and an article brief in 2.6s (cached repeat 6ms). Event 2 surfaced conflicting casualty figures (Al Jazeera at least 12 dead; Economic Times, NDTV and Times of India at least 27 dead) with per-publisher citations. Hidden reasoning is disabled for this model because with reasoning enabled it consumed the whole token budget; responses cut off by the token limit are rejected and fall back. `/health`, AI Analysis, Event Detail and Settings show the cloud provider as configured with no provider errors; articles without a publisher summary still use the local extractive brief. No local LLM is configured or used.

Not performed here (needs your accounts/secrets): actual deployment to Supabase/Render/Vercel, execution of `migrations/001_initial_schema.sql` against a live Supabase project, and the scheduled GitHub Actions run.

---

## Limitations & responsible use

- **Published summaries only.** Analysis is based on headlines and RSS summaries, not full article text, so shared-claim detection can miss overlap that only exists in the full body. The UI states this.
- **Event clustering is statistical.** Some genuine events may not cluster when publishers use very different wording, and threshold tuning is a trade-off between precision and recall. Only clusters with 2+ articles from 2+ publishers are shown as events.
- **Local NER is heuristic.** Without spaCy, entity extraction uses a gazetteer plus capitalized-phrase rules; unusual names or headline capitalization can produce imperfect entities. Event summaries list only entities found in the reports.
- **Lightweight embeddings are lexical-semantic.** Hashing word 1–2 grams with synonym expansion is fast and free-tier friendly, but less capable than a transformer model. Switch to `sentence_transformers` on a larger machine for better semantic recall.
- **Unavailable publishers are not covered.** Reuters, AP and The Indian Express are not collected automatically; the app says so wherever coverage is described. No scraping bypass is implemented.
- **No bias scores.** The comparison page highlights differences in wording and reported details; it deliberately does not rate bias or decide which account is true.
- **AI can be wrong.** Read outputs as aids, check cited publishers, and verify with original sources. The UI repeats this disclaimer.
- **Cloud LLM depends on third-party quotas and keys.** OpenRouter free models have request/day limits and can be rate-limited or unavailable; provider errors (401/402/429/timeouts) are shown in `/health`, AI Analysis and Settings, and summaries fall back to local extractive output. OpenRouter bills paid models, and Ollama Cloud has no free tier (HTTP 402 without credits). Caches are in memory per backend process and are lost on restart; on Render free tier the backend sleeps after inactivity, so caches start cold.
- **Scheduled collection depends on free-tier uptime and GitHub cron reliability.** If the backend is asleep or the workflow is delayed, the latest collection timestamp shows the gap.
- **Rate limiter is per-instance and in-memory.** It is a basic abuse guard, not a distributed edge limiter.
- **Auth is minimal.** PBKDF2-HMAC-SHA256 password hashing, JWT bearer tokens, no email verification/password reset/refresh-token rotation. Use a unique password; not intended for sensitive data.
- **`002_pgvector_optional.sql` is not wired into queries.** It only provisions optional infrastructure; semantic search currently runs in Python over JSON embeddings.

---

## License & content

No license file is included; treat the code as a personal/educational project and review publisher terms before public or commercial use. NewsScope AI stores only metadata, headlines, links and permitted RSS summaries, and always links readers to the original publisher.
