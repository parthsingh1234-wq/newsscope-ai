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
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  Clock3,
  Flame,
  GitCompareArrows,
  Layers,
  Newspaper,
  RefreshCw,
  Radio,
  ServerCog,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useTheme } from '../context/ThemeContext.jsx';
import SearchBar from '../components/SearchBar.jsx';
import StatCard from '../components/StatCard.jsx';
import ArticleCard, { ArticleCardSkeleton } from '../components/ArticleCard.jsx';
import EventCard, { EventCardSkeleton } from '../components/EventCard.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { CHART_COLORS, formatDateTime, formatNumber, formatRelativeTime, formatDateShort } from '../utils/format.js';

function ChartTooltip({ active, payload, label, dark }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs shadow-lg ${
        dark ? 'border-ink-600 bg-ink-850 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
      }`}
    >
      <p className="font-semibold">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name || entry.dataKey} className="mt-0.5">
          {entry.name || 'Articles'}: <span className="font-bold tabular-nums">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

function Panel({ title, subtitle, icon: Icon, action, children, className = '' }) {
  return (
    <section className={`card p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            {Icon ? <Icon className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" /> : null}
            {title}
          </h2>
          {subtitle ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function OverviewPage() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const dark = theme === 'dark';
  const [briefArticle, setBriefArticle] = useState(null);

  const analytics = useApi(() => api.getAnalytics(), []);
  const events = useApi(() => api.listEvents({ page: 1, page_size: 4, sort: 'publishers' }), []);
  const articles = useApi(() => api.listArticles({ page: 1, page_size: 6 }), []);
  const trending = useApi(() => api.getTrending({ limit: 7 }), []);

  const refreshAll = () => {
    analytics.refetch();
    events.refetch();
    articles.refetch();
    trending.refetch();
  };

  const a = analytics.data;
  const axisColor = dark ? '#7c8ca6' : '#64748b';
  const gridColor = dark ? '#1c2b44' : '#e2e8f0';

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

  const totalArticles = a?.total_articles ?? 0;
  const hasData = totalArticles > 0;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-ink-700/60 bg-gradient-to-br from-ink-900 via-ink-850 to-ink-800 p-6 text-white shadow-card-dark sm:p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'radial-gradient(600px circle at 85% 0%, rgba(59,130,246,0.28), transparent 55%), radial-gradient(400px circle at 0% 100%, rgba(20,184,166,0.14), transparent 60%)',
          }}
          aria-hidden="true"
        />
        <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-accent-300">
              <Radio className="h-4 w-4" /> AI news intelligence
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-[1.1]">
              See the complete picture.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Global and Indian headlines in one place - enriched with full article text when available (publicly extracted or publisher-provided in its RSS feed), clustered into events, compared across publishers, and searchable in plain language.
              Every headline links to the original publisher.
            </p>
            <div className="mt-6">
              <SearchBar
                size="lg"
                showExamples
                placeholder="Search events, people, countries, topics or ask a question…"
                onSubmit={(q) => navigate(`/explore?q=${encodeURIComponent(q)}`)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              { to: '/explore', icon: Newspaper, title: 'Explore News', text: 'Hybrid semantic + keyword search' },
              { to: '/events', icon: Layers, title: 'Event Clusters', text: 'One event, many publishers' },
              { to: '/comparison', icon: GitCompareArrows, title: 'Compare Coverage', text: 'Shared, exclusive & differing claims' },
              { to: '/ai-analysis', icon: BrainCircuit, title: 'AI Analysis', text: 'Cited event synthesis' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group rounded-xl border border-white/10 bg-white/[0.06] p-4 transition-colors hover:border-accent-400/60 hover:bg-white/[0.1]"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-5 w-5 text-accent-300" aria-hidden="true" />
                    <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{item.text}</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Stats */}
      {analytics.error ? (
        <ErrorState error={analytics.error} onRetry={analytics.refetch} title="Could not load analytics" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={Newspaper}
            label="Articles tracked"
            value={analytics.loading && !a ? '—' : formatNumber(a?.total_articles)}
            hint={
              a
                ? `${formatNumber(a.articles_last_24h)} published in the last 24h${
                    a.articles_with_content ? ` · ${formatNumber(a.articles_with_content)} with full article text` : ''
                  }`
                : 'Loading…'
            }
            accent="blue"
            delay={0}
          />
          <StatCard
            icon={Layers}
            label="Active event clusters"
            value={analytics.loading && !a ? '—' : formatNumber(a?.total_events)}
            hint="Clusters covered by 2+ publishers"
            accent="violet"
            delay={0.05}
          />
          <StatCard
            icon={ServerCog}
            label="Sources online"
            value={analytics.loading && !a ? '—' : `${a?.active_sources ?? 0}/${a?.total_sources ?? 0}`}
            hint={a ? `${a.unavailable_sources} unavailable without public feeds` : 'Loading…'}
            accent="emerald"
            delay={0.1}
          />
          <StatCard
            icon={Clock3}
            label="Latest collection"
            value={
              analytics.loading && !a
                ? '—'
                : a?.latest_collected_at
                  ? formatRelativeTime(a.latest_collected_at)
                  : 'Not yet'
            }
            hint={a?.latest_collected_at ? formatDateTime(a.latest_collected_at) : 'Awaiting first collection run'}
            accent="amber"
            delay={0.15}
          />
        </div>
      )}

      {!analytics.loading && a && !hasData ? (
        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-ink-700 dark:bg-ink-850/60">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Activity className="h-4 w-4 text-accent-600 dark:text-accent-400" /> No articles collected yet
            </h2>
          </div>
          <div className="grid gap-5 p-5 md:grid-cols-3">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">1. Trigger a collection sweep</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Call <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-ink-800">POST /admin/collect</code> with the{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-ink-800">X-Admin-Key</code> header. The GitHub Actions
                workflow runs this automatically every 30 minutes once configured.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">2. Articles are processed</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Each new headline is classified, embedded, de-duplicated and grouped into multi-publisher event clusters.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">3. Explore the intelligence</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                You can also start collection from <Link to="/settings" className="link-underline font-medium text-accent-600 dark:text-accent-400">Settings → Admin tools</Link>{' '}
                with your admin key.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Charts */}
      {hasData ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel
            title="Publishing activity"
            subtitle="Articles published per day over the last 7 days"
            icon={Activity}
            className="lg:col-span-2"
            action={
              <button type="button" onClick={refreshAll} className="btn-ghost px-2 py-1.5 text-xs" aria-label="Refresh dashboard data">
                <RefreshCw className={`h-3.5 w-3.5 ${analytics.loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            }
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} tickLine={false} axisLine={false} />
                  <Tooltip content={<ChartTooltip dark={dark} />} />
                  <Area type="monotone" dataKey="count" name="Articles" stroke="#3b82f6" strokeWidth={2} fill="url(#overviewArea)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Category mix" subtitle="Share of collected articles by category" icon={Flame}>
            {categoryData.length ? (
              <div className="flex flex-col items-center gap-2">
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
                <ul className="grid w-full grid-cols-1 gap-1.5">
                  {categoryData.map((entry, index) => (
                    <li key={entry.category} className="flex items-center gap-2 text-xs">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-slate-600 dark:text-slate-300">{entry.category}</span>
                      <span className="ml-auto font-semibold tabular-nums text-slate-800 dark:text-slate-100">{entry.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">No category data yet.</p>
            )}
          </Panel>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Latest events */}
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                  <Layers className="h-5 w-5 text-accent-600 dark:text-accent-400" /> Latest event clusters
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Stories reported by multiple publishers, grouped by semantic similarity and time.
                </p>
              </div>
              <Link to="/events" className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs">
                All events <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {events.error ? (
              <ErrorState error={events.error} onRetry={events.refetch} title="Could not load events" />
            ) : events.loading && !events.data ? (
              <div className="grid gap-4 md:grid-cols-2">
                <EventCardSkeleton />
                <EventCardSkeleton />
              </div>
            ) : events.data?.items?.length ? (
              <div className="grid gap-4 md:grid-cols-2">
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

          {/* Latest articles */}
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                  <Newspaper className="h-5 w-5 text-accent-600 dark:text-accent-400" /> Latest headlines
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Fresh reports from global and Indian publishers. Links open the original article.
                </p>
              </div>
              <Link to="/explore" className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs">
                Explore all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {articles.error ? (
              <ErrorState error={articles.error} onRetry={articles.refetch} title="Could not load articles" />
            ) : articles.loading && !articles.data ? (
              <div className="grid gap-4 md:grid-cols-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <ArticleCardSkeleton key={i} />
                ))}
              </div>
            ) : articles.data?.items?.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {articles.data.items.map((article) => (
                  <ArticleCard key={article.id} article={article} compact onOpenBrief={setBriefArticle} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Newspaper}
                title="No articles yet"
                description="Run a collection sweep to pull the latest headlines from enabled publishers."
              />
            )}
          </section>
        </div>

        {/* Right rail */}
        <div className="space-y-6">
          <Panel
            title="Trending topics"
            subtitle={trending.data ? `Cross-publisher topics · last ${trending.data.window_hours}h` : 'Cross-publisher topics'}
            icon={TrendingUp}
            action={
              <Link to="/trending" className="btn-ghost px-2 py-1.5 text-xs">
                More <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {trending.error ? (
              <ErrorState error={trending.error} onRetry={trending.refetch} title="Could not load trending topics" />
            ) : trending.loading && !trending.data ? (
              <div className="space-y-3" role="status" aria-label="Loading trending topics">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-200 dark:bg-ink-700" />
                ))}
              </div>
            ) : trending.data?.topics?.length ? (
              <ol className="space-y-2.5">
                {trending.data.topics.map((topic, index) => (
                  <li key={topic.topic} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold tabular-nums text-slate-500 dark:bg-ink-800 dark:text-slate-400">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/explore?q=${encodeURIComponent(topic.topic)}`}
                        className="block truncate text-sm font-semibold text-slate-800 hover:text-accent-600 dark:text-slate-100 dark:hover:text-accent-400"
                      >
                        {topic.topic}
                      </Link>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {topic.publisher_count} publishers · {topic.article_count} articles
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Trending topics will appear once recent multi-publisher coverage is collected.
              </p>
            )}
          </Panel>

          <Panel title="Coverage by publisher" subtitle="Top publishers by collected articles" icon={Newspaper}>
            {sourceData.length ? (
              <div className="space-y-4">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sourceData} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: axisColor }} tickLine={false} axisLine={false} />
                      <YAxis
                        type="category"
                        dataKey="shortName"
                        width={92}
                        tick={{ fontSize: 11, fill: axisColor }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip content={<ChartTooltip dark={dark} />} cursor={{ fill: dark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }} />
                      <Bar dataKey="count" name="Articles" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={12} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-ink-850/70 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <GitCompareArrows className="h-3.5 w-3.5 text-accent-500" /> Compare how publishers frame an event
                  </span>
                  <Link to="/comparison" className="font-semibold text-accent-600 hover:underline dark:text-accent-400">
                    Open
                  </Link>
                </div>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">Publisher breakdown appears after collection.</p>
            )}
          </Panel>
        </div>
      </div>

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </div>
  );
}
