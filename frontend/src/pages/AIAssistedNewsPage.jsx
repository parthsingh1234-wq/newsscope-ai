import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe2,
  Info,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import BriefSections from '../components/BriefSections.jsx';
import ErrorState from '../components/ErrorState.jsx';
import { LoadingBlock, Spinner } from '../components/Loading.jsx';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { formatDateTime, formatModelName } from '../utils/format.js';

const RECENT_STORAGE_KEY = 'newsscope_ai_news_recent';
const SUGGESTIONS = [
  'Defence news in India today',
  'Indian elections and state politics',
  'Latest global markets news',
  'Artificial intelligence regulation news',
  'Climate and energy news today',
  'Top world news today',
];
const RESULT_OPTIONS = [5, 8, 10];

const STEPS = [
  {
    title: 'You ask a news question',
    body: 'Type a topic or question — from Indian state elections and defence procurement to global markets or the latest AI policy news.',
  },
  {
    title: 'Nemotron searches the live web',
    body: "OpenRouter's web search plugin runs a real internet search for Nemotron and hands it current pages and excerpts, not stored headlines.",
  },
  {
    title: 'You get a cited briefing',
    body: 'Nemotron writes the bottom line, latest developments and open questions, with clickable citations to the publisher pages it used.',
  },
];

function readRecentQueries() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => typeof item === 'string' && item.trim()).slice(0, 5);
  } catch {
    return [];
  }
}

function resultOptions(serverMax, serverDefault) {
  const ceiling = Math.max(3, Math.min(10, Number(serverMax) || 10));
  const values = [...RESULT_OPTIONS, Number(serverDefault) || 8]
    .filter((value) => value >= 3 && value <= ceiling)
    .sort((a, b) => a - b);
  return [...new Set(values)];
}

export default function AIAssistedNewsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusState = useApi(() => api.aiNewsStatus(), []);
  const status = statusState.data;
  const available = Boolean(status?.available);

  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [maxResults, setMaxResults] = useState(8);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState(readRecentQueries);
  const requestSeq = useRef(0);

  useEffect(() => {
    if (status?.default_max_results) setMaxResults(status.default_max_results);
  }, [status?.default_max_results]);

  // A previous result belongs to the previous status/configuration; clear it if
  // live web search becomes unavailable so stale output is not mistaken as live.
  useEffect(() => {
    if (status && !status.available) setResult(null);
  }, [status]);

  const options = resultOptions(status?.max_results, status?.default_max_results);
  const cacheMinutes = status?.cache_ttl_seconds
    ? Math.max(1, Math.round(status.cache_ttl_seconds / 60))
    : null;
  const loadingStatus = statusState.loading && !status;
  const inputDisabled = loading || !available;
  const canSubmit = !loading && available && query.trim().length >= 2;

  const runSearch = async (rawQuery = query) => {
    const term = String(rawQuery ?? '').replace(/\s+/g, ' ').trim();
    if (term.length < 2 || loading || !available) return;
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setQuery(term);
    setError(null);
    setResult(null);
    setLoading(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('q', term);
    setSearchParams(nextParams, { replace: true });
    try {
      const response = await api.aiNewsSearch({
        query: term,
        max_results: Number(maxResults),
      });
      if (seq !== requestSeq.current) return;
      setResult(response);
      const nextRecent = [term, ...recent.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 5);
      setRecent(nextRecent);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(nextRecent));
      } catch {
        // localStorage may be unavailable in some embedded contexts
      }
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    runSearch(query);
  };

  return (
    <div>
      <PageHeader
        icon={Newspaper}
        eyebrow="AI Assisted News"
        title="Search the live web with Nemotron"
        description="Give NVIDIA Nemotron 3.5 internet access through OpenRouter and ask it to search the news. Nemotron runs a live web search, reads the returned pages and writes its own cited briefing — separate from the NewsScope archive."
      />

      {/* Internet access / model status */}
      <section
        className="card-strong overflow-hidden"
        aria-label="Internet access status"
      >
        <div className="grid gap-0 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="border-b border-rule p-5 dark:border-white/10 sm:p-6 lg:border-b-0 lg:border-r">
            {statusState.error && !status ? (
              <div role="alert" className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="story-kicker">Internet access</p>
                  <h2 className="mt-1 text-[22px] font-semibold leading-tight text-ink-900 dark:text-white">
                    Could not check live web search
                  </h2>
                  <p className="mt-1.5 break-words text-[13px] leading-relaxed text-ink-500 dark:text-slate-400">
                    {statusState.error.message || 'The backend status check failed.'}
                  </p>
                  <button type="button" onClick={statusState.refetch} className="btn-secondary mt-3">
                    <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
                  </button>
                </div>
              </div>
            ) : loadingStatus ? (
              <div role="status" aria-label="Checking live web search status">
                <div className="flex items-center gap-2 text-sm text-ink-500 dark:text-slate-400">
                  <Spinner className="h-4 w-4 text-bbc-red" /> Checking whether Nemotron has internet access…
                </div>
                <LoadingBlock lines={3} className="mt-4" />
              </div>
            ) : status ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      available
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                    }`}
                  >
                    {available ? (
                      <Wifi className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <WifiOff className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="story-kicker">Internet access</p>
                    <h2 className="mt-1 text-[22px] font-semibold leading-tight text-ink-900 dark:text-white">
                      {available ? 'Live web search is on' : 'Live web search is unavailable'}
                    </h2>
                  </div>
                  <span
                    className={`chip ml-auto border ${
                      available
                        ? 'border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-amber-600/30 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                    }`}
                  >
                    {available ? 'ONLINE' : 'OFFLINE'}
                  </span>
                </div>
                <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="min-w-0 rounded-xl border border-white/60 bg-white/60 px-3.5 py-2.5 dark:border-white/10 dark:bg-white/5">
                    <dt className="label mb-1">OpenRouter model</dt>
                    <dd className="break-all text-[13px] font-semibold text-ink-800 dark:text-slate-100">
                      {status.model ? formatModelName(status.model) : 'Not set'}
                    </dd>
                  </div>
                  <div className="min-w-0 rounded-xl border border-white/60 bg-white/60 px-3.5 py-2.5 dark:border-white/10 dark:bg-white/5">
                    <dt className="label mb-1">Provider &amp; web access</dt>
                    <dd className="break-words text-[12px] font-medium text-ink-800 dark:text-slate-100">
                      <span className="font-mono">{status.provider}</span> · {status.web_search_engine}
                    </dd>
                  </div>
                </dl>
                {available ? (
                  <p className="mt-3 text-[13px] leading-relaxed text-ink-500 dark:text-slate-400">
                    OpenRouter gives this model live internet results through its web search plugin
                    (Exa for Nemotron). OpenRouter bills each web search to your credits, even when
                    the model is marked as free.
                    {cacheMinutes ? ` Identical searches are cached for ${cacheMinutes} minutes.` : ''}
                  </p>
                ) : (
                  <p
                    role="status"
                    className="mt-3 rounded-xl border border-amber-600/30 border-l-4 border-l-amber-600 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900 dark:border-amber-500/30 dark:border-l-amber-500 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    {status.reason || 'Live web search is not available on this server.'}
                  </p>
                )}
              </>
            ) : null}
          </div>

          <div className="bg-white/40 p-5 dark:bg-white/[0.03] sm:p-6">
            <p className="section-title mb-3">How this panel differs</p>
            <ul className="space-y-2.5 text-[13px] text-ink-600 dark:text-slate-300">
              {[
                "Nemotron searches the live internet through OpenRouter's web search plugin and writes the briefing from the results it receives.",
                'The model is asked to cite facts inline with publisher links, and the source cards list the web results behind the briefing. Click either to open the original page.',
                'This panel does not read the NewsScope archive. If live search fails it shows the error rather than falling back to local text.',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                  <span className="leading-relaxed">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Search form */}
      <form
        onSubmit={handleSubmit}
        className="card-strong mt-5 p-5 sm:p-7"
        aria-label="Search the live web with Nemotron"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bbc-red-tint text-bbc-red dark:bg-red-500/10 dark:text-red-300">
            <Globe2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-[24px] font-bold leading-tight tracking-[-0.015em] text-ink-900 dark:text-white sm:text-[26px]">
              What should Nemotron search the news for?
            </h2>
            <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-500 dark:text-slate-400">
              Ask about a current event, country, company or policy. Press Enter or use the button
              below to run a live web search and get Nemotron&apos;s cited briefing.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="ai-news-query" className="label">
              News question or topic
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
                aria-hidden="true"
              />
              <input
                id="ai-news-query"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={300}
                placeholder="e.g. Latest defence news in India today"
                className="input h-12 pl-9 text-[15px]"
                autoComplete="off"
                disabled={inputDisabled}
                aria-describedby="ai-news-query-hint"
              />
            </div>
          </div>
          <div className="w-full lg:w-36">
            <label htmlFor="ai-news-sources" className="label">
              Web sources
            </label>
            <select
              id="ai-news-sources"
              value={maxResults}
              onChange={(event) => setMaxResults(Number(event.target.value))}
              className="input h-12"
              disabled={inputDisabled}
            >
              {options.map((value) => (
                <option key={value} value={value}>
                  {value} results
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary h-12 shrink-0 px-6 text-[14px]" disabled={!canSubmit}>
            {loading ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
            {loading ? 'Searching the web…' : 'Search live web'}
          </button>
        </div>
        <p id="ai-news-query-hint" className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink-500 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Use 2–300 characters. Your query is sent to OpenRouter, and the results come from
            third-party websites that Nemotron cites in its briefing.
          </span>
        </p>

        <div className="mt-4 border-t border-rule pt-4 dark:border-white/10">
          <p className="label">Try a live search</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => runSearch(suggestion)}
                disabled={loading || !available}
                className="chip border border-rule bg-white/60 px-3.5 py-1.5 text-[12px] font-medium normal-case tracking-normal text-ink-700 shadow-sm transition-colors hover:border-bbc-red/50 hover:bg-white hover:text-bbc-red disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:border-red-300 dark:hover:text-red-300"
              >
                {suggestion}
              </button>
            ))}
          </div>
          {recent.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.055em] text-ink-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Recent
              </span>
              {recent.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => runSearch(item)}
                  disabled={loading || !available}
                  className="max-w-full truncate rounded-full border border-dashed border-rule-strong px-3 py-1 text-xs text-ink-600 transition-colors hover:border-bbc-red hover:text-bbc-red disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20 dark:text-slate-300 dark:hover:border-red-300 dark:hover:text-red-300"
                >
                  {item}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </form>

      {loading ? (
        <div
          className="card-strong mt-5 p-5 sm:p-7"
          role="status"
          aria-label="Nemotron is searching the live web"
        >
          <div className="flex items-center gap-2 text-[15px] font-semibold text-ink-800 dark:text-slate-100">
            <Spinner className="h-5 w-5 text-bbc-red" /> Nemotron is searching the live web…
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-500 dark:text-slate-400">
            OpenRouter is running a live web search and Nemotron is reading the results. This usually
            takes 10–30 seconds.
          </p>
          <LoadingBlock lines={6} className="mt-5" />
        </div>
      ) : null}

      {error && !loading ? (
        <div className="mt-5">
          <ErrorState
            error={error}
            title="The live web search failed"
            onRetry={() => runSearch(query)}
          />
        </div>
      ) : null}

      {result && !loading ? (
        <article
          className="card-strong mt-5 overflow-hidden"
          aria-label="Nemotron live web news briefing"
        >
          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="story-kicker">Nemotron live web briefing</span>
              <span className="chip border border-rule bg-white/55 text-[10px] font-semibold text-ink-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                {formatModelName(result.generated_by)}
              </span>
              <span className="chip border border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Wifi className="h-3 w-3" aria-hidden="true" /> Internet access used
              </span>
              {result.cached ? (
                <span className="chip border border-rule bg-white/55 text-ink-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                  <Clock className="h-3 w-3" aria-hidden="true" /> Cached
                </span>
              ) : null}
            </div>

            <h2 className="mt-3 break-words font-display text-[28px] font-bold leading-[1.15] tracking-[-0.02em] text-ink-900 dark:text-white sm:text-[34px]">
              {result.query}
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-500 dark:text-slate-400">
              <span>{result.web_search_engine}</span>
              <span aria-hidden="true">·</span>
              <span>
                {result.sources.length} source{result.sources.length === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {result.cached
                  ? 'Cached result'
                  : `Live search in ${(Number(result.took_ms || 0) / 1000).toFixed(1)}s`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatDateTime(result.searched_at)}</span>
            </p>

            <div className="mt-5">
              <BriefSections text={result.answer} size="lg" richLinks />
            </div>
          </div>

          <div className="border-t border-rule bg-white/40 p-5 dark:border-white/10 dark:bg-white/[0.03] sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="story-kicker">Sources from the live search</p>
                <h3 className="mt-1 font-display text-[24px] font-bold leading-tight tracking-[-0.015em] text-ink-900 dark:text-white sm:text-[26px]">
                  Web sources Nemotron used
                </h3>
              </div>
              <span className="text-xs text-ink-500 dark:text-slate-400">
                {result.sources.length} result{result.sources.length === 1 ? '' : 's'} · opens in new tabs
              </span>
            </div>

            {result.sources.length ? (
              <ol
                className="mt-4 grid gap-3 md:grid-cols-2"
                aria-label="Web sources from the live search"
              >
                {result.sources.map((source, index) => (
                  <li key={source.url} className="min-w-0">
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-bbc-red/40 hover:shadow-glass dark:border-white/10 dark:bg-white/5 dark:hover:border-red-300/50 dark:hover:bg-white/[0.07] dark:hover:shadow-glass-dark"
                    >
                      <span className="flex items-center gap-2 text-[11px] font-bold uppercase leading-none tracking-[0.055em] text-bbc-red dark:text-red-300">
                        <span className="tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                        <span className="min-w-0 truncate">{source.domain}</span>
                        <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </span>
                      <span className="mt-2 break-words font-display text-[17.5px] font-bold leading-snug tracking-[-0.01em] text-ink-900 underline-offset-4 group-hover:text-bbc-red group-hover:underline dark:text-white dark:group-hover:text-red-300">
                        {source.title}
                      </span>
                      {source.snippet ? (
                        <span className="mt-2 line-clamp-4 text-[13.5px] leading-relaxed text-ink-500 [overflow-wrap:anywhere] dark:text-slate-400">
                          {source.snippet}
                        </span>
                      ) : null}
                    </a>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
                Nemotron did not return extractable source links for this search. Treat this briefing
                with extra caution and verify it elsewhere.
              </p>
            )}

            <div className="mt-5 flex flex-col gap-3 border-t border-rule pt-4 text-xs leading-relaxed text-ink-500 dark:border-white/10 dark:text-slate-400 sm:flex-row sm:items-start sm:justify-between">
              <p className="flex max-w-3xl items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{result.caveats}</span>
              </p>
              <Link
                to={`/explore?q=${encodeURIComponent(result.query)}`}
                className="btn-secondary shrink-0 whitespace-nowrap"
              >
                Search archive <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </article>
      ) : null}

      {!result && !loading && !error ? (
        <section className="mt-5 grid gap-4 md:grid-cols-3" aria-label="How AI Assisted News works">
          {STEPS.map((step, index) => (
            <div key={step.title} className="card-solid p-5">
              <span className="glass-label">Step {index + 1}</span>
              <h3 className="mt-3 font-display text-[21px] font-bold leading-snug tracking-[-0.01em] text-ink-900 dark:text-white">
                {step.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-500 dark:text-slate-400">
                {step.body}
              </p>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
