import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe2,
  KeyRound,
  Landmark,
  LogIn,
  LogOut,
  Moon,
  Play,
  RefreshCw,
  ServerCog,
  Settings as SettingsIcon,
  ShieldCheck,
  Sun,
  UserRound,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api, API_URL } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/Badges.jsx';
import ErrorState from '../components/ErrorState.jsx';
import { LoadingBlock, Spinner } from '../components/Loading.jsx';
import { formatDateTime, formatModelName, formatNumber, formatRelativeTime } from '../utils/format.js';

function SettingsSection({ icon: Icon, title, description, children, actions }) {
  return (
    <section className="card border-t border-rule p-5 dark:border-t-bbc-red sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[22px] font-semibold leading-tight text-slate-900 dark:text-white">
            <Icon className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" /> {title}
          </h2>
          {description ? <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function CheckRow({ ok, label, value, detail }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      {ok === true ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
      ) : ok === false ? (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{label}</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">{value}</span>
        </div>
        {detail ? <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400">{detail}</p> : null}
      </div>
    </li>
  );
}

function AdminTools({ onAfterRun }) {
  const { push } = useToast();
  const [adminKey, setAdminKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(null); // 'collect' | 'reprocess' | 'enrich' | null
  const [result, setResult] = useState(null);
  const [runError, setRunError] = useState(null);

  const run = async (kind) => {
    if (!adminKey.trim()) {
      setRunError('Enter the admin API key first. It is sent only as the X-Admin-Key header for this request and is not stored.');
      return;
    }
    setBusy(kind);
    setRunError(null);
    setResult(null);
    try {
      const data =
        kind === 'collect'
          ? await api.adminCollect(adminKey.trim())
          : kind === 'enrich'
            ? await api.adminReprocess(adminKey.trim(), {
                recompute_embeddings: true,
                detect_duplicates: true,
                rebuild_events: true,
                enrich_content: true,
              })
            : await api.adminReprocess(adminKey.trim(), { recompute_embeddings: true, detect_duplicates: true, rebuild_events: true });
      setResult({ kind, data });
      push(
        kind === 'collect'
          ? 'Collection sweep finished.'
          : kind === 'enrich'
            ? 'Article text backfill finished.'
            : 'Reprocessing finished.',
        'success',
      );
      onAfterRun?.();
    } catch (error) {
      const message =
        error.status === 401
          ? 'Admin key missing. Enter the X-Admin-Key configured on the backend.'
          : error.status === 403
            ? 'The admin key was rejected (403). Check that it matches ADMIN_API_KEY on the backend.'
            : error.status === 503
              ? 'Admin endpoints are disabled because ADMIN_API_KEY is not configured on the backend.'
              : error.message || 'The admin request failed.';
      setRunError(message);
      push(message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="border border-amber-600/25 border-l-4 border-l-amber-600 bg-amber-50/70 p-4 dark:border-amber-500/25 dark:border-l-amber-500 dark:bg-amber-500/[0.06]">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <p className="text-xs leading-relaxed text-amber-950/80 dark:text-amber-100/80">
            These endpoints are protected with an <code className="rounded-xl bg-amber-100 px-1 py-0.5 font-mono text-[11px] text-amber-900 dark:bg-white/10 dark:text-amber-200">X-Admin-Key</code>{' '}
            header. The GitHub Actions collection job uses the same key from repository secrets. The key you type here lives only in this
            component&apos;s memory — it is never saved to localStorage, cookies or the URL, and disappears when you leave the page.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1">
          <span className="label">Admin API key</span>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type={showKey ? 'text' : 'password'}
              value={adminKey}
              onChange={(event) => setAdminKey(event.target.value)}
              placeholder="Paste ADMIN_API_KEY"
              className="input pl-9 pr-10"
              autoComplete="off"
              spellCheck={false}
              aria-label="Admin API key"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-sm p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label={showKey ? 'Hide admin key' : 'Show admin key'}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => run('collect')} className="btn-primary" disabled={Boolean(busy)}>
            {busy === 'collect' ? <Spinner className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {busy === 'collect' ? 'Collecting…' : 'Run collection sweep'}
          </button>
          <button type="button" onClick={() => run('reprocess')} className="btn-secondary" disabled={Boolean(busy)}>
            {busy === 'reprocess' ? <Spinner className="h-4 w-4" /> : <RefreshCw className={`h-4 w-4 ${busy === 'reprocess' ? 'animate-spin' : ''}`} />}
            {busy === 'reprocess' ? 'Reprocessing…' : 'Reprocess & rebuild'}
          </button>
          <button type="button" onClick={() => run('enrich')} className="btn-secondary" disabled={Boolean(busy)}>
            {busy === 'enrich' ? <Spinner className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            {busy === 'enrich' ? 'Fetching text…' : 'Backfill article text'}
          </button>
        </div>
      </div>
      {busy === 'collect' || busy === 'enrich' ? (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {busy === 'collect'
            ? 'Fetching every live publisher feed and enriching new articles from public pages where allowed, then embedding, de-duplicating and re-clustering. This can take a minute or more.'
            : 'Politely fetching public article pages (robots.txt respected, rate-limited, paywalls never bypassed) to enrich up to 160 stored reports per run, then re-embedding and re-clustering. Blocked publishers keep their feed summaries; slow publishers can make this take a few minutes.'}
        </p>
      ) : null}

      {runError ? (
        <div className="mt-4 flex items-start gap-2 border border-red-600/30 border-l-4 border-l-red-600 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800 dark:border-red-500/30 dark:border-l-red-500 dark:bg-red-500/[0.07] dark:text-red-300" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{runError}</p>
        </div>
      ) : null}

      {result ? (
        <div className="mt-4 rounded-2xl border border-rule bg-white/55 p-4 dark:border-white/10 dark:bg-white/5">
          {result.kind === 'collect' ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="chip border border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Sweep complete
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {result.data.duration_seconds}s · finished {formatDateTime(result.data.finished_at)}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  ['Sources OK', result.data.sources_succeeded],
                  ['Sources failed', result.data.sources_failed],
                  ['Unavailable', result.data.sources_unavailable],
                  ['Fetched', result.data.articles_fetched],
                  ['Inserted', result.data.articles_inserted],
                  ['Skipped dupes', result.data.articles_skipped_duplicates],
                ].map(([label, value]) => (
                  <div key={label} className="border-t border-rule bg-white/70 px-3 py-2 dark:border-white/10 dark:bg-slate-900/60">
                    <dt className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">{label}</dt>
                    <dd className="mt-0.5 font-serif text-[20px] font-bold leading-none tabular-nums text-slate-900 dark:text-white">{value}</dd>
                  </div>
                ))}
              </dl>
              {result.data.processing ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Post-processing: {formatNumber(result.data.processing.articles_embedded)} embedded ·{' '}
                  {formatNumber(result.data.processing.near_duplicates_flagged)} near-duplicates flagged ·{' '}
                  {result.data.processing.clustering?.events_created ?? 0} events built
                  {result.data.processing.content_enrichment?.attempted !== undefined
                    ? ` · ${result.data.processing.content_enrichment.extracted} of ${result.data.processing.content_enrichment.attempted} pages extracted`
                    : ''}
                  {result.data.processing.processing_error ? ` · warning: ${result.data.processing.processing_error}` : ''}
                </p>
              ) : null}
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-semibold text-accent-700 dark:text-accent-300">
                  Per-publisher results ({result.data.channels?.length || 0})
                </summary>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <tr className="border-b border-rule dark:border-white/10">
                        <th className="py-2 pr-3 font-semibold">Publisher</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 pr-3 text-right font-semibold">Fetched</th>
                        <th className="py-2 pr-3 text-right font-semibold">Inserted</th>
                        <th className="py-2 font-semibold">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule dark:divide-ink-800">
                      {result.data.channels.map((channel) => (
                        <tr key={channel.slug}>
                          <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-100">{channel.source}</td>
                          <td className="py-2 pr-3">
                            <StatusBadge status={channel.status} />
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{channel.articles_fetched}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{channel.articles_inserted}</td>
                          <td className="py-2 text-slate-500 dark:text-slate-400">{channel.error || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="chip border border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />{' '}
                  {result.kind === 'enrich' ? 'Article text backfill complete' : 'Reprocessing complete'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  embeddings: {result.data.embedding_backend?.active_backend || '—'}
                </span>
              </div>
              {result.kind === 'enrich' && result.data.content_enrichment ? (
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {result.data.content_enrichment.extracted} of {result.data.content_enrichment.attempted} pages extracted ·{' '}
                  {result.data.content_enrichment.failed} blocked or unavailable
                  {Object.keys(result.data.content_enrichment.status_counts || {}).length
                    ? ` (${Object.entries(result.data.content_enrichment.status_counts)
                        .map(([status, count]) => `${status}: ${count}`)
                        .join(', ')})`
                    : ''}
                  .
                </p>
              ) : null}
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                {formatNumber(result.data.articles_embedded)} articles re-embedded ·{' '}
                {formatNumber(result.data.near_duplicates_flagged)} near-duplicates flagged ·{' '}
                {result.data.clustering?.events_created ?? 0} events created from {result.data.clustering?.candidate_articles ?? 0}{' '}
                candidate articles.
              </p>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user, token, openAuthModal, logout } = useAuth();
  const [regionFilter, setRegionFilter] = useState('all');

  const health = useApi(() => api.health(), []);
  const status = useApi(() => api.getSourceStatus(), []);

  const refreshAll = () => {
    health.refetch();
    status.refetch();
  };

  const deps = health.data?.dependencies || {};
  const sources = status.data?.sources || [];
  const summary = status.data?.summary || {};
  const filteredSources = regionFilter === 'all' ? sources : sources.filter((s) => s.region === regionFilter);
  const activeSources = sources.filter((s) => s.status === 'active');

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Settings"
        icon={SettingsIcon}
        title="Preferences, account, sources and operations"
        description="Control how NewsScope AI looks, manage your account, inspect backend health and publisher coverage, and trigger collection or reprocessing with an admin key."
        actions={
          <button type="button" onClick={refreshAll} className="btn-secondary" disabled={health.loading || status.loading}>
            <RefreshCw className={`h-4 w-4 ${health.loading || status.loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Appearance */}
        <SettingsSection icon={Sun} title="Appearance" description="NewsScope AI uses a bright editorial front page by default; the dark workspace is there for low-light reading.">
          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Theme">
            {[
              { key: 'light', label: 'Light mode', icon: Sun, hint: 'White and newsprint grey surfaces' },
              { key: 'dark', label: 'Dark workspace', icon: Moon, hint: 'Charcoal surfaces, light text' },
            ].map((option) => {
              const Icon = option.icon;
              const active = theme === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setTheme(option.key)}
                  aria-pressed={active}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-bbc-red bg-bbc-red-tint/60 ring-1 ring-bbc-red dark:bg-red-500/10'
                      : 'border-rule hover:border-bbc-red dark:border-white/10 dark:hover:border-red-400'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${active ? 'text-accent-600 dark:text-accent-300' : 'text-slate-400'}`} />
                  <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{option.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{option.hint}</p>
                </button>
              );
            })}
          </div>
        </SettingsSection>

        {/* Account */}
        <SettingsSection icon={UserRound} title="Account" description="An account lets you bookmark articles privately. Browsing, search, clusters and comparisons never require signing in.">
          {token && user ? (
            <div>
              <div className="flex items-center gap-3 border border-rule border-l-4 border-l-bbc-red p-4 dark:border-white/10 dark:border-l-bbc-red">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-bbc-red text-sm font-bold uppercase text-white">
                  {user.email.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user.email}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Signed in</p>
                </div>
                <span className="ml-auto chip border border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">Active session</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/bookmarks" className="btn-primary">
                  <Bookmark className="h-4 w-4" /> Open bookmarks
                </Link>
                <button type="button" onClick={logout} className="btn-secondary">
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                You are browsing as a guest. Sign in or create an account to save articles to your bookmarks.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => openAuthModal('login')} className="btn-primary">
                  <LogIn className="h-4 w-4" /> Sign in
                </button>
                <button type="button" onClick={() => openAuthModal('register')} className="btn-secondary">
                  Create account
                </button>
              </div>
            </div>
          )}
        </SettingsSection>
      </div>

      {/* Backend & health */}
      <SettingsSection
        icon={ServerCog}
        title="Backend & AI engines"
        description="Live diagnostics from the FastAPI backend. On free-tier hosting the service may sleep when idle; the first request can take up to a minute to wake it."
      >
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="chip border border-rule bg-white/55 font-mono text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">{API_URL}</span>
          {health.data?.version ? <span className="chip border border-rule bg-white/55 text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">v{health.data.version}</span> : null}
          {health.data?.environment ? (
            <span className="chip border border-rule bg-white/55 text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">{health.data.environment}</span>
          ) : null}
        </div>

        {health.error ? (
          <ErrorState error={health.error} onRetry={health.refetch} title="Backend health check failed" />
        ) : health.loading && !health.data ? (
          <LoadingBlock lines={5} />
        ) : health.data ? (
          <ul className="divide-y divide-rule dark:divide-ink-700">
            <CheckRow
              ok={health.data.status === 'ok'}
              label="API"
              value={health.data.status === 'ok' ? 'Reachable' : 'Degraded'}
              detail={health.data.status === 'ok' ? null : 'The API is responding but one or more dependencies are unhealthy.'}
            />
            <CheckRow
              ok={deps.database?.status === 'ok'}
              label="Database"
              value={deps.database?.status === 'ok' ? 'Connected' : 'Error'}
              detail={
                deps.database?.status === 'ok'
                  ? `${formatNumber(deps.database.articles)} articles · ${formatNumber(deps.database.events)} events · ${formatNumber(deps.database.sources)} sources${
                      deps.database.articles_with_content
                        ? ` · ${formatNumber(deps.database.articles_with_content)} with full article text`
                        : ''
                    }`
                  : deps.database?.error
              }
            />
            <CheckRow
              ok={Boolean(deps.embeddings?.active_backend)}
              label="Embedding engine"
              value={deps.embeddings?.active_backend || 'unknown'}
              detail={
                deps.embeddings
                  ? `${deps.embeddings.model} · ${deps.embeddings.dimensions} dimensions · requested mode: ${deps.embeddings.requested_mode}${
                      deps.embeddings.fallback_active ? ' · lightweight fallback active' : ''
                    }${deps.embeddings.load_error ? ` · load note: ${deps.embeddings.load_error}` : ''}`
                  : null
              }
            />
            <CheckRow
              ok={deps.ai_provider?.configured === true && !deps.ai_provider?.last_error}
              label="AI summarisation provider"
              value={
                deps.ai_provider?.mode === 'local_llm'
                  ? `Ollama (local)${deps.ai_provider.model ? ` · ${formatModelName(deps.ai_provider.model)}` : ''}`
                  : deps.ai_provider?.mode === 'remote_ai'
                    ? `Cloud LLM (${deps.ai_provider.provider}${deps.ai_provider.model ? ` · ${formatModelName(deps.ai_provider.model)}` : ''})`
                    : 'Local extractive fallback'
              }
              detail={
                deps.ai_provider?.configured
                  ? `${
                      deps.ai_provider.mode === 'local_llm'
                        ? 'A local Ollama model writes summaries on this machine. First generation can take up to a minute on CPU and is then cached in memory. '
                        : 'Prompts are grounded in collected text; provider failures automatically fall back to the local summariser. '
                    }${
                      deps.ai_provider.last_error
                        ? `Last attempt failed and fell back: ${deps.ai_provider.last_error}`
                        : 'No provider errors recorded.'
                    }`
                  : 'No AI API key is configured, which is fully supported. Event summaries and article briefs are assembled locally from collected headlines, publisher summaries and full article text when available (publicly extracted or publisher-provided in its RSS feed), with citations. Set AI_PROVIDER and the matching key on the backend to enable a hosted LLM.'
              }
            />
          </ul>
        ) : null}
      </SettingsSection>

      {/* Sources */}
      <SettingsSection
        icon={Database}
        title="Sources & coverage"
        description="Every publisher NewsScope AI knows about, with its live collection status. Publishers without a permitted public feed are listed as unavailable rather than scraped or faked."
        actions={
          <div className="inline-flex border border-rule-strong bg-white/70 p-0.5 dark:border-white/20 dark:bg-white/5" role="group" aria-label="Filter sources by region">
            {[
              { key: 'all', label: `All ${sources.length || ''}`.trim() },
              { key: 'global', label: 'Global' },
              { key: 'india', label: 'India' },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setRegionFilter(option.key)}
                aria-pressed={regionFilter === option.key}
                className={`rounded-sm px-2.5 py-1 text-xs font-semibold transition-colors ${
                  regionFilter === option.key
                    ? 'bg-ink-900 text-white dark:bg-slate-100 dark:text-ink-900'
                    : 'text-ink-500 hover:text-bbc-red dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      >
        {status.error ? (
          <ErrorState error={status.error} onRetry={status.refetch} title="Could not load source status" />
        ) : status.loading && !status.data ? (
          <LoadingBlock lines={6} />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="chip border border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">{summary.active ?? 0} active feeds</span>
              {(summary.unavailable ?? 0) > 0 ? (
                <span className="chip border border-amber-600/25 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">{summary.unavailable} unavailable</span>
              ) : null}
              {(summary.error ?? 0) > 0 ? (
                <span className="chip border border-red-600/25 bg-red-50 text-red-800 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">{summary.error} in error</span>
              ) : null}
              <span className="chip border border-rule bg-white/55 text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                {summary.total ?? sources.length} publishers tracked
              </span>
              <span className="ml-auto text-slate-500 dark:text-slate-400">
                Last successful collection:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {status.data?.latest_collection_at ? formatRelativeTime(status.data.latest_collection_at) : 'never'}
                </span>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-rule text-[10px] uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-semibold">Publisher</th>
                    <th className="py-2.5 pr-4 font-semibold">Region</th>
                    <th className="py-2.5 pr-4 font-semibold">Integration</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 text-right font-semibold">Articles</th>
                    <th className="py-2.5 font-semibold">Last checked / note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule dark:divide-ink-800">
                  {filteredSources.map((source) => (
                    <tr key={source.id} className="align-top">
                      <td className="py-3 pr-4">
                        <a
                          href={source.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-accent-700 dark:text-white dark:hover:text-accent-300"
                        >
                          {source.name} <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{source.country}</p>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                          {source.region === 'india' ? <Landmark className="h-3.5 w-3.5" /> : <Globe2 className="h-3.5 w-3.5" />}
                          {source.region === 'india' ? 'India' : 'Global'}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="chip border border-rule bg-white/55 text-[11px] text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                          {source.integration_type}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={source.status} />
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                        {formatNumber(source.article_count)}
                      </td>
                      <td className="max-w-md py-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {source.last_error ? (
                          <p className="text-amber-700 dark:text-amber-300">{source.last_error}</p>
                        ) : source.notes ? (
                          <p>{source.notes}</p>
                        ) : null}
                        {source.last_successful_collection ? (
                          <p className="mt-1" title={formatDateTime(source.last_successful_collection)}>
                            Last success {formatRelativeTime(source.last_successful_collection)}
                          </p>
                        ) : source.last_checked ? (
                          <p className="mt-1">Checked {formatRelativeTime(source.last_checked)}</p>
                        ) : (
                          <p className="mt-1">Not checked yet</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeSources.length === 0 && sources.length > 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No feed has succeeded yet. Trigger a collection sweep below (or wait for the scheduled GitHub Actions job) to populate articles.
              </p>
            ) : null}
          </>
        )}
      </SettingsSection>

      {/* Admin */}
      <SettingsSection
        icon={Wrench}
        title="Admin tools"
        description="Trigger a collection sweep immediately, or recompute embeddings, near-duplicate flags and event clusters across stored articles."
      >
        <AdminTools
          onAfterRun={() => {
            health.refetch();
            status.refetch();
          }}
        />
      </SettingsSection>

      <div className="flex items-start gap-2.5 border border-rule border-l-4 border-l-ink-900 bg-white/55 px-4 py-3 text-xs leading-relaxed text-slate-500 dark:border-white/10 dark:border-l-slate-200 dark:text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong className="font-semibold text-slate-700 dark:text-slate-200">Data & privacy.</strong> NewsScope AI stores article metadata,
          headlines, publisher summaries, publisher-supplied RSS article bodies and capped text extracted politely from public article pages
          (robots.txt respected, one request at a time per publisher), embeddings and links to the original articles. It never bypasses paywalls,
          logins or bot challenges, and exposes only short attributed previews of stored article text. Bookmarks are visible only to the signed-in
          account that created them.
        </p>
      </div>
    </div>
  );
}
