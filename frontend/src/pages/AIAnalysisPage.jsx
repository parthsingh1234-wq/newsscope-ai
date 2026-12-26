import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  GitCompareArrows,
  Info,
  Layers,
  RefreshCw,
  ServerCog,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import PageHeader from '../components/PageHeader.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { CategoryBadge } from '../components/Badges.jsx';
import { LoadingBlock, Spinner } from '../components/Loading.jsx';
import PublisherAvatar from '../components/PublisherAvatar.jsx';
import { formatDateTime, formatNumber, formatRelativeTime } from '../utils/format.js';

const MODE_COPY = {
  local_extractive_fallback: {
    title: 'Local extractive synthesis',
    badge: 'No API key required',
    description:
      'Summaries are assembled on the backend from the collected headlines, publisher summaries and full article text when available (publicly extracted or publisher-provided in its RSS feed). Every sentence is linked to the report it came from. No text is invented, and no data leaves your deployment.',
  },
  local_llm: {
    title: 'Local Ollama model with extractive fallback',
    badge: 'Local LLM configured',
    description:
      'A local Ollama model generates summaries on this machine. Prompts are restricted to collected headlines, publisher summaries and full article text when available (publicly extracted or publisher-provided in its RSS feed), require uncertainty to be stated and conflicting reports to be flagged. Generated summaries are cached in memory, and any provider error falls back to the local extractive summary.',
  },
  remote_ai: {
    title: 'Cloud LLM with local fallback',
    badge: 'Cloud LLM configured',
    description:
      'A cloud LLM provider is configured. Prompts are restricted to collected headlines, publisher summaries and full article text when available (publicly extracted or publisher-provided in its RSS feed), require uncertainty to be stated and conflicting reports to be flagged, and any provider error falls back to the local extractive summary.',
  },
  llm_unavailable: {
    title: 'Cloud LLM unavailable — extractive fallback active',
    badge: 'LLM error',
    description:
      'An LLM provider is configured, but the last request failed. Summaries use the local extractive fallback until the provider succeeds; the error returned by the provider is shown below.',
  },
};

function EngineStatusCard({ health }) {
  const deps = health?.dependencies || {};
  const ai = deps.ai_provider || {};
  const embeddings = deps.embeddings || {};
  const database = deps.database || {};
  const remote = Boolean(ai.configured);
  const degraded = remote && Boolean(ai.last_error);
  const copy = degraded ? MODE_COPY.llm_unavailable : MODE_COPY[ai.mode] || MODE_COPY.local_extractive_fallback;

  return (
    <section className="card overflow-hidden">
      <div className="grid gap-0 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="border-b border-slate-200 p-5 dark:border-ink-700 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-2">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                degraded
                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
              }`}
            >
              {degraded ? <AlertTriangle className="h-5 w-5" /> : remote ? <Bot className="h-5 w-5" /> : <Cpu className="h-5 w-5" />}
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{copy.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Provider: <span className="font-mono">{ai.provider || 'none'}</span>
                {ai.model ? <span className="font-mono"> · {ai.model}</span> : null}
              </p>
            </div>
            <span
              className={`ml-auto chip ${
                degraded
                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : remote
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
              }`}
            >
              {copy.badge}
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{copy.description}</p>
          {degraded ? (
            <p
              className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
              role="status"
            >
              The last LLM attempt failed, so the extractive fallback was used:{' '}
              <span className="break-words font-mono">{ai.last_error}</span>
            </p>
          ) : null}
          <div className="mt-4 grid gap-2 text-xs text-slate-500 dark:text-slate-400 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-ink-850/70">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Embeddings</span>
              <p className="mt-0.5 break-all font-mono text-[11px]">
                {embeddings.active_backend || '—'} · {embeddings.dimensions || '—'} dims
              </p>
              <p className="mt-0.5 break-all">{embeddings.model || ''}</p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-ink-850/70">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                <Database className="h-3 w-3" /> Database
              </span>
              <p className="mt-0.5">
                {database.status === 'ok'
                  ? `${formatNumber(database.articles)} articles · ${formatNumber(database.events)} events · ${formatNumber(database.sources)} sources${
                      database.articles_with_content
                        ? ` · ${formatNumber(database.articles_with_content)} with full article text`
                        : ''
                    }`
                  : database.error || 'Unavailable'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-slate-50/70 p-5 dark:bg-ink-850/40">
          <p className="section-title mb-3">How NewsScope AI keeps synthesis honest</p>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            {[
              'Every statement is traced to a collected headline, publisher summary or full article text (publicly extracted or publisher-provided in its RSS feed), with a source link.',
              'When publishers disagree, the conflict is surfaced rather than smoothed over.',
              'Public article pages are fetched politely: robots.txt is respected, requests are rate-limited per publisher, and paywalls, logins and bot challenges are never bypassed. Publisher-supplied RSS bodies and capped extracted text are stored; only short attributed previews are shown in the app.',
              'AI output is labelled with its generator so you always know whether a remote LLM or the local fallback wrote it.',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span className="leading-relaxed">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function EventSynthesis({ eventId, onChange }) {
  const events = useApi(() => api.listEvents({ page: 1, page_size: 50, sort: 'publishers', min_publishers: 1 }), []);
  const detail = useApi(() => api.getEvent(eventId), [eventId], { immediate: Boolean(eventId) });

  const list = events.data?.items || [];

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Layers className="h-4 w-4 text-accent-600 dark:text-accent-400" /> Event synthesis
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Choose a corroborated event cluster to synthesise what its publishers reported, with citations.
          </p>
        </div>
        <label className="w-full sm:w-72">
          <span className="sr-only">Select event</span>
          <select
            value={eventId || ''}
            onChange={(event) => onChange(event.target.value)}
            className="input"
            disabled={events.loading || !list.length}
          >
            {events.loading && !events.data ? <option value="">Loading events…</option> : null}
            {!events.loading && !list.length ? <option value="">No event clusters available</option> : null}
            {list.map((item) => (
              <option key={item.id} value={item.id}>
                {item.publisher_count} publishers · {item.title.slice(0, 70)}
                {item.title.length > 70 ? '…' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      {events.error ? (
        <div className="mt-4">
          <ErrorState error={events.error} onRetry={events.refetch} title="Could not load event clusters" />
        </div>
      ) : !events.loading && events.data && !list.length ? (
        <div className="mt-5">
          <EmptyState
            icon={Layers}
            title="No event clusters yet"
            description="Event synthesis needs clusters formed from at least two publishers. Run a collection sweep and the clustering job will create them automatically."
          />
        </div>
      ) : null}

      {eventId ? (
        <div className="mt-5">
          {detail.error ? (
            <ErrorState error={detail.error} onRetry={detail.refetch} title="Could not generate event synthesis" />
          ) : detail.loading && !detail.data ? (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-ink-700">
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400" role="status">
                <Spinner className="h-4 w-4 text-accent-500" /> Synthesising coverage from collected reports…
              </div>
              <div className="mt-4">
                <LoadingBlock lines={5} />
              </div>
            </div>
          ) : detail.data ? (
            <div className={detail.loading ? 'opacity-60 transition-opacity' : ''}>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-ink-700 sm:p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryBadge category={detail.data.category} />
                  <span className="chip bg-slate-100 text-slate-600 dark:bg-ink-800 dark:text-slate-300">
                    {detail.data.publisher_count} publishers · {detail.data.article_count} reports
                  </span>
                  {detail.data.summary?.generated_by ? (
                    <span className="chip bg-accent-500/10 font-mono text-[10px] text-accent-700 dark:text-accent-300">
                      {detail.data.summary.generated_by}
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-3 font-serif text-xl font-bold leading-snug text-slate-900 dark:text-white">
                  {detail.data.title}
                </h3>

                {detail.data.summary ? (
                  <>
                    <p className="mt-4 whitespace-pre-line rounded-xl border border-accent-500/25 bg-accent-500/[0.06] p-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {detail.data.summary.overview}
                    </p>

                    {detail.data.summary.key_developments?.length ? (
                      <div className="mt-5">
                        <p className="section-title mb-3">Key developments with citations</p>
                        <ol className="space-y-3">
                          {detail.data.summary.key_developments.map((item, index) => (
                            <li
                              key={`${item.article_id}-${index}`}
                              className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-ink-700 dark:bg-ink-850/50"
                            >
                              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{item.text}</p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-700 dark:text-slate-300">{item.publisher}</span>
                                {item.published_at ? <span>· {formatDateTime(item.published_at)}</span> : null}
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 font-medium text-accent-700 hover:underline dark:text-accent-300"
                                >
                                  Read at publisher <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : null}

                    {detail.data.summary.entities?.length ? (
                      <div className="mt-5">
                        <p className="section-title mb-2">Entities</p>
                        <div className="flex flex-wrap gap-1.5">
                          {detail.data.summary.entities.map((entity) => (
                            <span key={entity} className="chip bg-slate-100 text-slate-700 dark:bg-ink-800 dark:text-slate-200">
                              {entity}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-5 flex items-start gap-2 rounded-lg bg-amber-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <p>{detail.data.summary.caveats}</p>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">No synthesis returned for this event.</p>
                )}

                <div className="mt-5 flex flex-wrap gap-2">
                  <Link to={`/events/${detail.data.id}`} className="btn-primary">
                    Open event cluster <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to={`/comparison/${detail.data.id}`} className="btn-secondary">
                    <GitCompareArrows className="h-4 w-4" /> Compare coverage
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ArticleBriefs({ initialArticleId }) {
  const [briefArticle, setBriefArticle] = useState(null);
  const [lookupId, setLookupId] = useState(initialArticleId || '');
  const [lookupError, setLookupError] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const recent = useApi(() => api.listArticles({ page: 1, page_size: 10, sort: 'latest' }), []);

  useEffect(() => {
    if (initialArticleId) setLookupId(String(initialArticleId));
  }, [initialArticleId]);

  const openLookup = async (event) => {
    event.preventDefault();
    const id = lookupId.trim();
    if (!id) return;
    if (!/^\d+$/.test(id)) {
      setLookupError('Enter a numeric article ID (shown in article brief links).');
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    try {
      const article = await api.getArticle(id);
      setBriefArticle(article);
    } catch (error) {
      setLookupError(error.message || 'Article not found.');
    } finally {
      setLookingUp(false);
    }
  };

  const items = recent.data?.items || [];

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <FileText className="h-4 w-4 text-accent-600 dark:text-accent-400" /> Article briefs
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            A plain-language brief built from an article&apos;s headline, publisher summary and full article text when available (publicly extracted or publisher-provided in its RSS feed), with the detected entities.
          </p>
        </div>
        <form onSubmit={openLookup} className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="text"
            inputMode="numeric"
            value={lookupId}
            onChange={(event) => setLookupId(event.target.value)}
            placeholder="Article ID"
            className="input w-32"
            aria-label="Article ID"
          />
          <button type="submit" className="btn-secondary shrink-0" disabled={lookingUp || !lookupId.trim()}>
            {lookingUp ? <Spinner className="h-4 w-4" /> : <Wand2 className="h-4 w-4" />} Generate
          </button>
        </form>
      </div>

      {lookupError ? (
        <p className="mt-3 flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400" role="alert">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {lookupError}
        </p>
      ) : null}

      <div className="mt-5">
        {recent.error ? (
          <ErrorState error={recent.error} onRetry={recent.refetch} title="Could not load recent articles" />
        ) : recent.loading && !recent.data ? (
          <LoadingBlock lines={6} />
        ) : items.length ? (
          <ul className="divide-y divide-slate-200 dark:divide-ink-700">
            {items.map((article) => (
              <li key={article.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                <PublisherAvatar name={article.source?.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug text-slate-800 dark:text-slate-100">{article.title}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {article.source?.name} · {formatRelativeTime(article.published_at)} · #{article.id}
                  </p>
                </div>
                <button type="button" onClick={() => setBriefArticle(article)} className="btn-secondary shrink-0 px-2.5 py-1.5 text-xs">
                  <Sparkles className="h-3.5 w-3.5" /> Brief
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={FileText}
            title="No articles to brief yet"
            description="Once a collection sweep has stored articles, the latest headlines will appear here for one-click briefs."
          />
        )}
      </div>

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </section>
  );
}

function LatestAICoverage() {
  const [briefArticle, setBriefArticle] = useState(null);
  const aiArticles = useApi(
    () => api.listArticles({ page: 1, page_size: 8, category: 'Artificial Intelligence', sort: 'latest' }),
    [],
  );
  const items = aiArticles.data?.items || [];

  return (
    <section className="card mt-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Bot className="h-4 w-4 text-cyan-600 dark:text-cyan-400" /> Latest AI news &amp; research coverage
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Dedicated feeds from OpenAI, Google AI, Hugging Face, TechCrunch AI, The Verge AI, Ars Technica, MIT Technology Review, The Guardian AI and global newsrooms.
          </p>
        </div>
        <Link to="/explore?q=Artificial+intelligence" className="btn-secondary shrink-0 text-xs">
          Explore all AI news <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-4">
        {aiArticles.error ? (
          <ErrorState error={aiArticles.error} onRetry={aiArticles.refetch} title="Could not load AI coverage" />
        ) : aiArticles.loading && !aiArticles.data ? (
          <LoadingBlock lines={5} />
        ) : items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((article) => (
              <div
                key={article.id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-colors hover:border-cyan-400/60 dark:border-ink-700 dark:bg-ink-850/40"
              >
                <div className="flex items-center gap-2">
                  <PublisherAvatar name={article.source?.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{article.source?.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatRelativeTime(article.published_at)}</p>
                  </div>
                  {article.has_extracted_content ? (
                    <span className="chip bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300">
                      {article.content_word_count} words
                    </span>
                  ) : null}
                </div>
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold leading-snug text-slate-900 hover:text-accent-600 dark:text-white dark:hover:text-accent-400"
                >
                  {article.title}
                </a>
                {article.summary || article.content_excerpt ? (
                  <p className="line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {article.content_excerpt || article.summary}
                  </p>
                ) : null}
                <div className="mt-auto flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setBriefArticle(article)}
                    className="btn-ghost px-2 py-1 text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Read AI brief
                  </button>
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-accent-600 hover:underline dark:text-accent-400"
                  >
                    Source <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Bot}
            title="No AI coverage collected yet"
            description="Run a collection sweep to pull the latest AI news from OpenAI, Google AI, TechCrunch, The Verge, Ars Technica, MIT Tech Review and more."
          />
        )}
      </div>

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </section>
  );
}

export default function AIAnalysisPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const eventParam = searchParams.get('event') || '';
  const articleParam = searchParams.get('article') || '';
  const health = useApi(() => api.health(), []);

  const setEventId = (id) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('event', id);
    else next.delete('event');
    setSearchParams(next, { replace: true });
  };

  // Auto-select the largest cluster when landing on the page without ?event=
  const defaultEvent = useApi(() => api.listEvents({ page: 1, page_size: 1, sort: 'publishers', min_publishers: 2 }), []);
  const firstEventId = useMemo(() => defaultEvent.data?.items?.[0]?.id, [defaultEvent.data]);

  useEffect(() => {
    if (!eventParam && firstEventId) {
      const next = new URLSearchParams(searchParams);
      next.set('event', String(firstEventId));
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventParam, firstEventId]);

  const activeEventId = eventParam || (firstEventId ? String(firstEventId) : '');

  return (
    <div>
      <PageHeader
        eyebrow="AI Analysis"
        icon={BrainCircuit}
        title="Cited synthesis, transparent about its engine"
        description="NewsScope AI turns clusters of reports into a source-grounded summary and builds briefs for individual articles. It shows which engine produced each output and falls back gracefully when an optional LLM is not configured."
        actions={
          <button type="button" onClick={health.refetch} className="btn-secondary" disabled={health.loading}>
            <RefreshCw className={`h-4 w-4 ${health.loading ? 'animate-spin' : ''}`} /> Refresh status
          </button>
        }
      />

      {health.error ? (
        <div className="mb-5">
          <ErrorState error={health.error} onRetry={health.refetch} title="Could not read AI engine status" />
        </div>
      ) : health.loading && !health.data ? (
        <div className="card mb-5 p-6">
          <LoadingBlock lines={4} />
        </div>
      ) : health.data ? (
        <div className="mb-5">
          <EngineStatusCard health={health.data} />
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[1.08fr_0.92fr]">
        <EventSynthesis eventId={activeEventId} onChange={setEventId} />
        <ArticleBriefs initialArticleId={articleParam} />
      </div>

      <LatestAICoverage />

      <section className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: ServerCog,
            title: 'Optional remote LLM',
            text: 'Set AI_PROVIDER and the matching API key on the backend to enable a hosted model. Keys stay server-side and are never sent to the browser.',
          },
          {
            icon: Cpu,
            title: 'Local fallback always available',
            text: 'Without a key — or if the provider fails — summaries are produced locally from collected text, so the feature never breaks.',
          },
          {
            icon: Activity,
            title: 'Observable engine',
            text: 'Every summary carries a generated_by label, and this page reads live backend health so you can see which mode is active right now.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="card p-5">
              <Icon className="h-5 w-5 text-accent-600 dark:text-accent-400" />
              <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{item.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.text}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
