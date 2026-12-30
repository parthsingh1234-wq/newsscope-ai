import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BrainCircuit,
  ExternalLink,
  Flame,
  GitCompareArrows,
  Layers,
  LogIn,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useRefresh } from '../context/RefreshContext.jsx';
import SearchBar from '../components/SearchBar.jsx';
import ArticleCard from '../components/ArticleCard.jsx';
import EventCard, { EventCardSkeleton } from '../components/EventCard.jsx';
import StoryImage from '../components/StoryImage.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import PublisherAvatar from '../components/PublisherAvatar.jsx';
import {
  CHART_COLORS,
  extractDomain,
  formatDateShort,
  formatDateTime,
  formatNumber,
  formatRelativeTime,
} from '../utils/format.js';

function ChartTooltip({ active, payload, label, dark }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className={`rounded-xl border px-3 py-2 text-xs shadow-overlay backdrop-blur-xl ${
        dark ? 'border-white/10 bg-slate-900/90 text-slate-100' : 'border-white/60 bg-white/90 text-ink'
      }`}
    >
      <p className="font-display font-semibold">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name || entry.dataKey} className="mt-0.5">
          {entry.name === 'Articles' || !entry.name ? 'Articles' : entry.name}:{' '}
          <span className="font-bold tabular-nums">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

function SectionHeading({ eyebrow, title, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div>
        {eyebrow ? <p className="story-kicker">{eyebrow}</p> : null}
        <h2 className="mt-1.5 font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink dark:text-white">
          {title}
        </h2>
      </div>
      {action}
    </div>
  );
}

function Panel({ title, subtitle, icon: Icon, action, children, className = '' }) {
  return (
    <section className={`card p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2.5 font-display text-[20px] font-semibold leading-[1.28] tracking-[-0.015em] text-ink dark:text-white">
            {Icon ? (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bbc-red-soft text-bbc-red dark:bg-red-500/15 dark:text-red-300">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            ) : null}
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-1.5 text-[13px] leading-snug text-ink-muted dark:text-slate-400">{subtitle}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function LeadStory({ article, onOpenBrief }) {
  const { isBookmarked, toggleBookmark } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!article) return null;
  const publisher = article.source?.name || 'Unknown publisher';
  const saved = isBookmarked(article.id);
  const fromPublisherFeed = article.content_status === 'feed_content';
  const briefTitle = article.has_extracted_content
    ? fromPublisherFeed
      ? "Generate an AI brief from the headline and publisher-provided RSS article text"
      : 'Generate an AI brief from the headline and publicly extracted article text'
    : 'Generate an AI brief from this article\'s headline and publisher summary';

  const handleBookmark = async () => {
    setBusy(true);
    try {
      await toggleBookmark(article.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card-strong group relative flex flex-col justify-between gap-5 overflow-hidden p-4 shadow-glass-lg dark:shadow-glass-dark sm:p-5 lg:col-span-7">
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        aria-hidden="true"
        className="relative block aspect-video w-full overflow-hidden rounded-xl bg-white/40 dark:bg-white/5"
      >
        <StoryImage
          src={article.thumbnail_url}
          category={article.category}
          decorative
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <span className="glass-label absolute left-3 top-3">
          Top story{article.category ? ` · ${article.category}` : ''}
        </span>
      </a>

      <div className="relative flex flex-1 flex-col gap-3.5 px-1 pb-1 sm:px-2 sm:pb-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-bbc-red px-2.5 py-1 font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-white">
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
            </span>
            Lead story
          </span>
          <time
            dateTime={article.published_at}
            title={formatDateTime(article.published_at)}
            className="ml-auto font-mono text-[12px] font-medium tracking-[0.02em] text-ink-muted dark:text-slate-400"
          >
            {formatRelativeTime(article.published_at)}
          </time>
        </div>

        <h2 className="text-balance font-display text-[28px] font-bold leading-[1.1] tracking-[-0.025em] text-ink dark:text-white sm:text-[34px] xl:text-[40px]">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-bbc-red dark:hover:text-red-300"
          >
            {article.title}
          </a>
        </h2>

        {article.summary ? (
          <p className="text-pretty font-body text-[16px] font-normal leading-[1.55] text-ink-muted dark:text-slate-300 sm:text-[17px]">
            {article.summary}
          </p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[14px] text-ink-muted dark:text-slate-400">
            <PublisherAvatar name={publisher} />
            <span className="font-display font-semibold text-ink dark:text-slate-100">{publisher}</span>
            {article.author ? <span className="truncate">· {article.author}</span> : null}
          </div>
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.02em] text-ink-muted dark:text-slate-400">
            {article.source?.region === 'india' ? 'India desk' : 'World desk'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a href={article.url} target="_blank" rel="noopener noreferrer" className="btn-primary min-h-[44px] px-5">
            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Read at {extractDomain(article.url) || publisher}
          </a>
          <button
            type="button"
            onClick={() => onOpenBrief?.(article)}
            className="btn-secondary min-h-[44px] px-5"
            title={briefTitle}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" /> AI brief
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBookmark}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark article'}
            aria-pressed={saved}
            title={saved ? 'Remove bookmark' : 'Save for later'}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
              saved
                ? 'border-bbc-red bg-bbc-red text-white'
                : 'border-white/60 bg-white/60 text-ink-muted backdrop-blur-md hover:bg-white/90 hover:text-bbc-red dark:border-white/15 dark:bg-white/10 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </article>
  );
}

function LatestDeskCard({ items }) {
  if (!items.length) return null;
  const [featured, ...updates] = items;
  return (
    <div className="card-strong group relative flex flex-col gap-4 overflow-hidden p-5">
      <header className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-bbc-red-soft px-3 py-1 dark:bg-red-500/15">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-bbc-red opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-bbc-red" />
          </span>
          <span className="font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-red dark:text-red-300">
            Latest desk
          </span>
        </span>
        <span className="font-mono text-[11px] font-medium uppercase leading-none tracking-[0.02em] text-ink-muted dark:text-slate-400">
          Updated {formatRelativeTime(featured.published_at)}
        </span>
      </header>

      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
        <a
          href={featured.url}
          target="_blank"
          rel="noopener noreferrer"
          className="relative aspect-video overflow-hidden rounded-xl bg-white/40 dark:bg-white/5 sm:col-span-5"
        >
          <StoryImage
            src={featured.thumbnail_url}
            category={featured.category}
            decorative
            className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </a>
        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-7">
          {featured.category ? <span className="story-kicker">{featured.category}</span> : null}
          <h3 className="text-balance font-display text-[20px] font-semibold leading-[1.28] tracking-[-0.015em] text-bbc-red dark:text-red-300">
            <a
              href={featured.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline underline-offset-4 decoration-2"
            >
              {featured.title}
            </a>
          </h3>
          {featured.summary ? (
            <p className="line-clamp-2 text-pretty text-[14px] leading-[1.55] text-ink-muted dark:text-slate-400">
              {featured.summary}
            </p>
          ) : null}
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.02em] text-ink-muted dark:text-slate-400">
            {featured.source?.name}
          </span>
        </div>
      </div>

      {updates.length ? (
        <ul className="flex flex-col gap-2.5 rounded-xl border border-white/60 bg-white/55 p-3.5 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
          {updates.map((item, index) => (
            <li key={item.id} className="flex items-baseline gap-3">
              <time
                dateTime={item.published_at}
                title={formatDateTime(item.published_at)}
                className={`shrink-0 font-mono text-[11px] font-medium tabular-nums leading-snug ${
                  index === 0 ? 'text-bbc-red dark:text-red-300' : 'text-ink-muted dark:text-slate-400'
                }`}
              >
                {formatRelativeTime(item.published_at)}
              </time>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 text-[14px] font-normal leading-[1.5] text-ink transition-colors hover:text-bbc-red dark:text-slate-100 dark:hover:text-red-300"
              >
                {item.title}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CompactStoryCard({ article }) {
  if (!article) return null;
  const publisher = article.source?.name || 'Unknown publisher';
  return (
    <a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      className="card-solid group flex h-full flex-col gap-3 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-glass dark:hover:border-white/20 dark:hover:shadow-glass-dark"
    >
      <div className="aspect-video w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
        <StoryImage
          src={article.thumbnail_url}
          category={article.category}
          decorative
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
      <span className="story-kicker-muted">{article.category || 'News'}</span>
      <h3 className="line-clamp-3 text-balance font-display text-[16px] font-semibold leading-[1.35] tracking-[-0.01em] text-ink transition-colors group-hover:text-bbc-red dark:text-white dark:group-hover:text-red-300">
        {article.title}
      </h3>
      <span className="mt-auto truncate font-mono text-[11px] font-medium uppercase tracking-[0.02em] text-ink-muted dark:text-slate-400">
        {publisher} · {formatRelativeTime(article.published_at)}
      </span>
    </a>
  );
}

function QuickReadCard({ article }) {
  if (!article) return null;
  const publisher = article.source?.name || 'Unknown publisher';
  return (
    <article className="card-solid flex h-full flex-col justify-between gap-3 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-glass dark:hover:shadow-glass-dark">
      <div className="flex flex-col gap-2">
        <span className="story-kicker">{article.category || 'News'}</span>
        <h3 className="text-balance font-display text-[20px] font-semibold leading-[1.28] tracking-[-0.015em] text-ink dark:text-white">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-bbc-red dark:hover:text-red-300"
          >
            {article.title}
          </a>
        </h3>
      </div>
      <span className="font-mono text-[12px] font-medium text-ink-muted dark:text-slate-400">
        {publisher} · {formatRelativeTime(article.published_at)}
      </span>
    </article>
  );
}

function PromoExploreCard() {
  return (
    <Link
      to="/explore"
      className="group relative flex h-full flex-col justify-between gap-4 overflow-hidden rounded-2xl bg-bbc-yellow p-5 text-ink shadow-sm transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="flex flex-col gap-3">
        <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-ink">
          <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-bbc-yellow/25 blur-2xl" aria-hidden="true" />
          <div className="relative flex w-[78%] items-center gap-2 rounded-full bg-white/10 px-4 py-3 ring-1 ring-white/15">
            <Search className="h-5 w-5 shrink-0 text-bbc-yellow" aria-hidden="true" />
            <span className="truncate font-body text-[13px] text-white/80">Ask about any story…</span>
            <span className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-bbc-red text-white">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>
        <span className="font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em]">
          Explore News
        </span>
        <h3 className="text-balance font-display text-[22px] font-bold leading-[1.22] tracking-[-0.015em]">
          Ask in plain language. Get grounded answers.
        </h3>
        <p className="text-pretty text-[14px] leading-[1.55] text-ink/80">
          Hybrid semantic and keyword search across every collected article — filtered by publisher, category or date.
        </p>
      </div>
      <footer>
        <span className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 font-display text-[14px] font-semibold leading-none tracking-[0.01em] text-white transition-colors group-hover:bg-slate-800">
          <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          Search the archive
        </span>
      </footer>
    </Link>
  );
}

function PromoComparisonCard() {
  return (
    <Link
      to="/comparison"
      className="group relative flex h-full flex-col justify-between gap-4 overflow-hidden rounded-2xl bg-bbc-orange p-5 text-white shadow-sm transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="flex flex-col gap-3">
        <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-ink">
          <div className="absolute -left-10 -bottom-10 h-44 w-44 rounded-full bg-bbc-orange/30 blur-2xl" aria-hidden="true" />
          <div className="relative flex items-center gap-3 rounded-2xl bg-white/10 px-5 py-3.5 ring-1 ring-white/15">
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">Outlet A</span>
            <GitCompareArrows className="h-6 w-6 text-bbc-orange" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">Outlet B</span>
          </div>
        </div>
        <span className="font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-white">
          Coverage Comparison
        </span>
        <h3 className="text-balance font-display text-[22px] font-bold leading-[1.22] tracking-[-0.015em] text-white">
          One event, many newsrooms.
        </h3>
        <p className="text-pretty text-[14px] leading-[1.55] text-white/85">
          See what publishers agree on, where their accounts differ, and which claims are exclusive to a single outlet.
        </p>
      </div>
      <footer className="flex items-center justify-between gap-3 pt-1">
        <span className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 font-display text-[14px] font-semibold leading-none tracking-[0.01em] text-white transition-colors group-hover:bg-slate-800">
          <GitCompareArrows className="h-[18px] w-[18px]" aria-hidden="true" />
          Compare coverage
        </span>
      </footer>
    </Link>
  );
}

function FrontPageSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-12" role="status" aria-label="Loading top stories">
      <div className="card-strong animate-pulse p-4 sm:p-5 lg:col-span-7">
        <div className="aspect-video w-full rounded-xl bg-slate-900/10 dark:bg-white/10" />
        <div className="mt-5 h-5 w-28 rounded-full bg-slate-900/10 dark:bg-white/10" />
        <div className="mt-3 h-10 w-11/12 rounded-lg bg-slate-900/10 dark:bg-white/10" />
        <div className="mt-2 h-10 w-4/5 rounded-lg bg-slate-900/10 dark:bg-white/10" />
        <div className="mt-4 h-4 w-full rounded-full bg-slate-900/5 dark:bg-white/5" />
        <div className="mt-2 h-4 w-10/12 rounded-full bg-slate-900/5 dark:bg-white/5" />
      </div>
      <div className="flex flex-col gap-6 lg:col-span-5">
        <div className="card-strong animate-pulse space-y-4 p-5">
          <div className="h-6 w-32 rounded-full bg-slate-900/10 dark:bg-white/10" />
          <div className="h-40 w-full rounded-xl bg-slate-900/5 dark:bg-white/5" />
          <div className="space-y-2 rounded-xl bg-white/40 p-3 dark:bg-white/5">
            <div className="h-4 w-full rounded-full bg-slate-900/10 dark:bg-white/10" />
            <div className="h-4 w-5/6 rounded-full bg-slate-900/10 dark:bg-white/10" />
            <div className="h-4 w-2/3 rounded-full bg-slate-900/10 dark:bg-white/10" />
          </div>
        </div>
        <div className="grid flex-1 grid-cols-1 gap-6 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="card-solid animate-pulse space-y-3 p-4">
              <div className="aspect-video w-full rounded-xl bg-slate-900/10 dark:bg-white/10" />
              <div className="h-3 w-20 rounded-full bg-slate-900/10 dark:bg-white/10" />
              <div className="h-5 w-11/12 rounded-lg bg-slate-900/10 dark:bg-white/10" />
              <div className="h-5 w-2/3 rounded-lg bg-slate-900/10 dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function NewsroomStatus({ analytics }) {
  const a = analytics.data;
  const loading = analytics.loading;
  const pending = loading && !a;
  const failed = !a && !!analytics.error;
  const placeholder = pending || failed;
  const pendingHint = failed ? 'Analytics unavailable right now' : 'Loading…';
  const rows = [
    {
      label: 'Articles tracked',
      value: placeholder ? '—' : formatNumber(a?.total_articles),
      hint: a ? `${formatNumber(a.articles_last_24h)} published in the last 24h` : pendingHint,
    },
    {
      label: 'Event clusters',
      value: placeholder ? '—' : formatNumber(a?.total_events),
      hint: 'Clusters covered by 2+ publishers',
    },
    {
      label: 'Sources online',
      value: placeholder ? '—' : `${a?.active_sources ?? 0}/${a?.total_sources ?? 0}`,
      hint: a ? `${a.unavailable_sources} unavailable without public feeds` : pendingHint,
    },
    {
      label: 'Latest collection',
      value: placeholder ? '—' : a?.latest_collected_at ? formatRelativeTime(a.latest_collected_at) : 'Not yet',
      hint: a?.latest_collected_at
        ? formatDateTime(a.latest_collected_at)
        : failed
          ? 'Retry analytics above'
          : 'Awaiting first collection run',
    },
  ];

  return (
    <section className="card p-5 sm:p-6" aria-label="Newsroom status">
      <p className="story-kicker">Live desk</p>
      <h2 className="mt-1.5 font-display text-[20px] font-semibold leading-tight tracking-[-0.015em] text-ink dark:text-white">
        By the numbers
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {rows.map((row) => (
          <div
            key={row.label}
            className="rounded-xl border border-white/60 bg-white/55 p-3.5 backdrop-blur-md dark:border-white/10 dark:bg-white/5"
          >
            <dt className="text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-ink-muted dark:text-slate-400">
              {row.label}
            </dt>
            <dd className="mt-2 break-words font-display text-[22px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink dark:text-white">
              {row.value}
            </dd>
            {row.hint ? (
              <dd className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-ink-muted dark:text-slate-400">{row.hint}</dd>
            ) : null}
          </div>
        ))}
      </dl>
      {a?.articles_with_content ? (
        <p className="mt-3 rounded-xl bg-bbc-red-soft px-3 py-2.5 text-[12px] leading-snug text-bbc-red dark:bg-red-500/10 dark:text-red-200">
          {formatNumber(a.articles_with_content)} articles include full text for grounded AI briefs.
        </p>
      ) : null}
    </section>
  );
}

export default function OverviewPage() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { user, openAuthModal } = useAuth();
  const { triggerRefresh, refreshing } = useRefresh();
  const dark = theme === 'dark';
  const [briefArticle, setBriefArticle] = useState(null);

  const analytics = useApi(() => api.getAnalytics(), []);
  const events = useApi(() => api.listEvents({ page: 1, page_size: 4, sort: 'publishers' }), []);
  const articles = useApi(() => api.listArticles({ page: 1, page_size: 12 }), []);
  const trending = useApi(() => api.getTrending({ limit: 7 }), []);

  const refreshAll = () => {
    analytics.refetch();
    events.refetch();
    articles.refetch();
    trending.refetch();
  };

  const handleRefresh = () => {
    refreshAll();
    triggerRefresh();
  };

  const a = analytics.data;
  const axisColor = dark ? '#94a3b8' : '#64748b';
  const gridColor = dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const areaColor = dark ? '#f07171' : '#bb1919';
  const barColor = dark ? '#e2e8f0' : '#0f172a';
  const anyLoading = analytics.loading || events.loading || articles.loading || trending.loading;

  const timelineData = useMemo(
    () =>
      (a?.timeline || []).map((row) => ({
        ...row,
        label: formatDateShort(row.date),
      })),
    [a?.timeline],
  );

  const categoryData = useMemo(() => {
    const rows = [...(a?.by_category || [])].sort((x, y) => y.count - x.count);
    if (rows.length <= 6) return rows;
    const head = rows.slice(0, 5);
    const rest = rows.slice(5).reduce((sum, row) => sum + row.count, 0);
    return [...head, { category: 'Other', count: rest }];
  }, [a?.by_category]);

  const sourceData = useMemo(
    () =>
      [...(a?.by_source || [])]
        .sort((x, y) => y.count - x.count)
        .slice(0, 8)
        .map((row) => ({ ...row, shortName: row.name.replace(/^The /, '') })),
    [a?.by_source],
  );

  const items = articles.data?.items || [];
  const lead = items[0];
  const deskItems = items.slice(1, 5);
  const sideStories = items.slice(5, 7);
  const quickRead = items.slice(7, 10);
  const aroundStory = items[10] || (items.length >= 11 ? items[10] : null);
  const totalArticles = a?.total_articles ?? 0;
  // The front page should not disappear just because /analytics is slow to wake
  // on a free-tier backend: stories, events and trending load independently.
  const hasData = totalArticles > 0 || items.length > 0;
  const analyticsPending = analytics.loading && !a;
  const showOnboarding =
    !hasData &&
    !analytics.error &&
    !analyticsPending &&
    !articles.error &&
    !articles.loading &&
    !!a &&
    !!articles.data;

  return (
    <div className="flex flex-col gap-8">
      {/* Floating frosted top-story bar */}
      <section
        aria-label="Top story"
        className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl border border-white/15 border-t-white/30 bg-bbc-red/90 px-5 py-3.5 text-white shadow-glass backdrop-blur-xl"
      >
        <div className="relative flex min-w-0 flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-1 font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-white">
            Top story
          </span>
          {lead ? (
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 max-w-full font-body text-[14px] leading-snug text-white hover:underline underline-offset-4 sm:truncate"
            >
              {lead.title}
            </a>
          ) : (
            <span className="font-body text-[14px] leading-snug text-white/90">
              {anyLoading ? 'Fetching the latest stories…' : 'The live news desk is ready for the next sweep.'}
            </span>
          )}
        </div>
        <span className="relative shrink-0 font-mono text-[12px] font-medium uppercase tracking-[0.02em] text-white/90">
          {lead ? formatRelativeTime(lead.published_at) : 'Live desk'}
        </span>
      </section>

      {/* Front page header row */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink dark:text-white">
            Top Stories
          </h1>
          <span className="font-mono text-[12px] font-medium uppercase tracking-[0.02em] text-ink-muted dark:text-slate-400">
            {formatDateShort(new Date())}
            {a?.latest_collected_at || lead?.collected_at
              ? ` · Collected ${formatRelativeTime(a?.latest_collected_at || lead.collected_at)}`
              : ''}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {refreshing ? (
            <span
              role="status"
              className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-bbc-red dark:text-red-300"
            >
              Fetching latest stories…
            </span>
          ) : null}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="pill disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Refresh dashboard data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${anyLoading || refreshing ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {/* Search the archive */}
      <section
        aria-label="Search the news"
        className="card grid gap-4 p-5 sm:p-6 lg:grid-cols-12 lg:items-center lg:gap-8"
      >
        <div className="lg:col-span-4">
          <p className="story-kicker">Search the archive</p>
          <h2 className="mt-2 text-balance font-display text-[20px] font-semibold leading-[1.28] tracking-[-0.015em] text-ink dark:text-white sm:text-[22px]">
            Ask in plain language. Get grounded answers.
          </h2>
        </div>
        <div className="lg:col-span-8">
          <SearchBar
            placeholder="Search events, people, countries, topics or ask a question…"
            onSubmit={(q) => navigate(`/explore?q=${encodeURIComponent(q)}`)}
            showExamples
          />
        </div>
      </section>

      {analytics.error ? (
        <section
          role="alert"
          className="card flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-ink dark:text-white">
                Dashboard analytics are still waking up
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-muted dark:text-slate-300">
                {analytics.error.message} Stories and event clusters below are still live.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={analytics.refetch}
            disabled={analytics.loading}
            className="pill shrink-0 self-start disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${analytics.loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Retry analytics
          </button>
        </section>
      ) : null}

      {showOnboarding ? (
        <section className="card p-6 sm:p-8">
          <p className="story-kicker">Getting started</p>
          <h2 className="mt-2 flex items-center gap-2.5 font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink dark:text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-bbc-red-soft text-bbc-red dark:bg-red-500/15 dark:text-red-300">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </span>
            No articles collected yet
          </h2>
          <div className="mt-6 grid gap-5 border-t border-rule pt-6 md:grid-cols-3">
            <div className="rounded-xl border border-white/60 bg-white/55 p-4 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
              <p className="font-display text-sm font-semibold text-ink dark:text-slate-100">1. Trigger a collection sweep</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted dark:text-slate-300">
                Call <code className="rounded-md bg-slate-900/10 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">POST /admin/collect</code>{' '}
                with the{' '}
                <code className="rounded-md bg-slate-900/10 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">X-Admin-Key</code> header. The
                GitHub Actions workflow runs this automatically every 30 minutes once configured.
              </p>
            </div>
            <div className="rounded-xl border border-white/60 bg-white/55 p-4 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
              <p className="font-display text-sm font-semibold text-ink dark:text-slate-100">2. Articles are processed</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted dark:text-slate-300">
                Each new headline is classified, embedded, de-duplicated and grouped into multi-publisher event clusters.
              </p>
            </div>
            <div className="rounded-xl border border-white/60 bg-white/55 p-4 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
              <p className="font-display text-sm font-semibold text-ink dark:text-slate-100">3. Explore the intelligence</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted dark:text-slate-300">
                You can also start collection from{' '}
                <Link to="/settings" className="font-semibold text-bbc-red underline decoration-bbc-red/30 underline-offset-4 hover:decoration-bbc-red dark:text-red-300">
                  Settings → Admin tools
                </Link>{' '}
                with your admin key.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Top stories render from /articles directly, independent of /analytics. */}
      {articles.error ? (
        <ErrorState error={articles.error} onRetry={articles.refetch} title="Could not load articles" />
      ) : articles.loading && !articles.data ? (
        <FrontPageSkeleton />
      ) : items.length ? (
        <section aria-label="Top stories" className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <LeadStory article={lead} onOpenBrief={setBriefArticle} />

          <div className="flex flex-col gap-6 lg:col-span-5">
            <LatestDeskCard items={deskItems} />
            {sideStories.length ? (
              <div className="grid flex-1 grid-cols-1 gap-6 sm:grid-cols-2">
                {sideStories.map((article) => (
                  <CompactStoryCard key={article.id} article={article} />
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : analyticsPending && !analytics.error ? (
        <FrontPageSkeleton />
      ) : a || analytics.error ? (
        <EmptyState
          icon={Newspaper}
          title="No articles yet"
          description="Run a collection sweep to pull the latest headlines from enabled publishers."
        />
      ) : null}

      {hasData ? (
        <>
          {/* Quick read solid strip */}
          {quickRead.length ? (
            <section aria-label="Quick read" className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {quickRead.map((article) => (
                <QuickReadCard key={article.id} article={article} />
              ))}
            </section>
          ) : null}

          {/* Around the world & India: story + coloured cross-promo cards */}
          <section aria-label="Around the world and India" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink dark:text-white">
                Around the world &amp; India
              </h2>
              <Link to="/global" className="pill">
                View all global news
              </Link>
            </div>
            <div className={`grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 ${aroundStory ? 'lg:grid-cols-3' : ''}`}>
              {aroundStory ? <ArticleCard article={aroundStory} onOpenBrief={setBriefArticle} /> : null}
              <PromoExploreCard />
              <PromoComparisonCard />
            </div>
          </section>

          {/* Dark frosted glass personalisation band */}
          <section
            aria-label="Bookmarks and AI analysis"
            className="glass-dark-card flex flex-wrap items-center justify-between gap-6 px-6 py-8 sm:px-8"
          >
            <div className="relative flex max-w-2xl flex-col gap-1.5">
              <p className="font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-yellow">
                Your reading list
              </p>
              <h2 className="text-balance font-display text-[22px] font-semibold leading-[1.28] tracking-[-0.015em] text-white sm:text-[26px]">
                Never lose a story worth following.
              </h2>
              <p className="text-pretty font-body text-[14px] leading-[1.55] text-white/80">
                Sign in to sync bookmarks across devices, or open your saved reading list. Reading and search stay open to everyone.
              </p>
            </div>
            <div className="relative flex flex-wrap items-center gap-3">
              {user ? (
                <Link to="/bookmarks" className="btn-primary min-h-[44px] px-6">
                  <Bookmark className="h-4 w-4" aria-hidden="true" /> Open bookmarks
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="btn-primary min-h-[44px] px-6"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" /> Sign in to sync bookmarks
                </button>
              )}
              <Link
                to="/ai-analysis"
                className="btn min-h-[44px] border border-white/25 bg-white/10 px-6 text-white backdrop-blur-md hover:bg-white/20"
              >
                <BrainCircuit className="h-4 w-4" aria-hidden="true" /> AI Analysis
              </Link>
            </div>
          </section>

          {/* Event clusters + rail */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="lg:col-span-8" aria-label="Event clusters">
              <SectionHeading
                eyebrow="One story, many newsrooms"
                title="Event clusters"
                action={
                  <Link to="/events" className="pill">
                    All events <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                }
              />
              {events.error ? (
                <ErrorState error={events.error} onRetry={events.refetch} title="Could not load events" />
              ) : events.loading && !events.data ? (
                <div className="grid gap-5 md:grid-cols-2">
                  <EventCardSkeleton />
                  <EventCardSkeleton />
                </div>
              ) : events.data?.items?.length ? (
                <div className="grid gap-5 md:grid-cols-2">
                  {events.data.items.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Layers}
                  title="No multi-publisher events yet"
                  description="Events appear when at least two different publishers cover the same story within the clustering window."
                />
              )}
            </section>

            <aside className="flex flex-col gap-6 lg:col-span-4">
              <Panel
                title="Trending topics"
                subtitle={trending.data ? `Cross-publisher topics · last ${trending.data.window_hours}h` : 'Cross-publisher topics'}
                icon={TrendingUp}
                action={
                  <Link to="/trending" className="pill px-3 py-1.5 text-[12px]">
                    More <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                }
              >
                {trending.error ? (
                  <ErrorState error={trending.error} onRetry={trending.refetch} title="Could not load trending topics" />
                ) : trending.loading && !trending.data ? (
                  <div className="space-y-3" role="status" aria-label="Loading trending topics">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-11 animate-pulse rounded-xl bg-slate-900/5 dark:bg-white/10" />
                    ))}
                  </div>
                ) : trending.data?.topics?.length ? (
                  <ol className="divide-y divide-rule">
                    {trending.data.topics.map((topic, index) => (
                      <li key={topic.topic} className="flex items-start gap-3 py-3 first:pt-1 last:pb-0">
                        <span className="w-6 shrink-0 font-display text-[20px] font-bold leading-none tabular-nums text-bbc-red dark:text-red-300">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/explore?q=${encodeURIComponent(topic.topic)}`}
                            className="block truncate font-display text-[15px] font-semibold leading-snug text-ink transition-colors hover:text-bbc-red dark:text-slate-100 dark:hover:text-red-300"
                          >
                            {topic.topic}
                          </Link>
                          <p className="mt-0.5 text-[12px] text-ink-muted dark:text-slate-400">
                            {topic.publisher_count} publishers · {topic.article_count} articles
                            {topic.category ? ` · ${topic.category}` : ''}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="py-6 text-center text-sm text-ink-muted dark:text-slate-400">
                    Trending topics will appear once recent multi-publisher coverage is collected.
                  </p>
                )}
              </Panel>

              <NewsroomStatus analytics={analytics} />

              {a ? (
                <Panel title="Coverage by publisher" subtitle="Top publishers by collected articles" icon={Newspaper}>
                  {sourceData.length ? (
                  <div className="space-y-4">
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={sourceData} layout="vertical" margin={{ top: 0, right: 16, left: 4, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="2 4" stroke={gridColor} horizontal={false} />
                          <XAxis
                            type="number"
                            allowDecimals={false}
                            tick={{ fontSize: 10, fill: axisColor }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            type="category"
                            dataKey="shortName"
                            width={92}
                            tick={{ fontSize: 11, fill: axisColor }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            content={<ChartTooltip dark={dark} />}
                            cursor={{ fill: dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)' }}
                          />
                          <Bar dataKey="count" name="Articles" fill={barColor} radius={[0, 6, 6, 0]} barSize={11} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-rule pt-3 text-[12px] text-ink-muted dark:text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <GitCompareArrows className="h-3.5 w-3.5 text-bbc-red dark:text-red-300" aria-hidden="true" /> Compare how
                        publishers frame an event
                      </span>
                      <Link
                        to="/comparison"
                        className="shrink-0 font-display font-bold uppercase tracking-[0.06em] text-bbc-red hover:underline dark:text-red-300"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                  ) : (
                    <p className="py-6 text-center text-sm text-ink-muted dark:text-slate-400">
                      Publisher breakdown appears after collection.
                    </p>
                  )}
                </Panel>
              ) : null}
            </aside>
          </div>

          {/* Data desk (only when analytics are available) */}
          {a ? (
          <section aria-label="NewsScope data desk">
            <SectionHeading
              eyebrow="Data desk"
              title="The week in collected coverage"
              action={
                <p className="max-w-md text-[13px] leading-snug text-ink-muted dark:text-slate-400">
                  Every chart is computed from articles collected by this NewsScope instance.
                </p>
              }
            />

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <Panel title="Publishing activity" subtitle="Articles published per day over the last 7 days" icon={Activity}>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={timelineData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="overviewArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={areaColor} stopOpacity={0.3} />
                            <stop offset="100%" stopColor={areaColor} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="2 4" stroke={gridColor} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                        <Tooltip content={<ChartTooltip dark={dark} />} />
                        <Area
                          type="monotone"
                          dataKey="count"
                          name="Articles"
                          stroke={areaColor}
                          strokeWidth={2.5}
                          fill="url(#overviewArea)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              </div>

              <div className="lg:col-span-4">
                <Panel title="Category mix" subtitle="Share of collected articles by category" icon={Flame} className="h-full">
                  {categoryData.length ? (
                    <div className="flex flex-col items-center gap-3">
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={categoryData}
                              dataKey="count"
                              nameKey="category"
                              innerRadius={46}
                              outerRadius={72}
                              paddingAngle={2}
                              stroke="none"
                            >
                              {categoryData.map((entry, index) => (
                                <Cell key={entry.category} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip content={<ChartTooltip dark={dark} />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <ul className="grid w-full grid-cols-1 gap-1.5 border-t border-rule pt-3">
                        {categoryData.map((entry, index) => (
                          <li key={entry.category} className="flex items-center gap-2 text-[13px]">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                              aria-hidden="true"
                            />
                            <span className="truncate text-ink-muted dark:text-slate-300">{entry.category}</span>
                            <span className="ml-auto font-semibold tabular-nums text-ink dark:text-slate-100">{entry.count}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="py-10 text-center text-sm text-ink-muted dark:text-slate-400">No category data yet.</p>
                  )}
                </Panel>
              </div>
            </div>
          </section>
          ) : null}

          <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
        </>
      ) : null}
    </div>
  );
}
