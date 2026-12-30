import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock3,
  ExternalLink,
  Flame,
  Info,
  Newspaper,
  Search,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import PageHeader from '../components/PageHeader.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { CategoryBadge } from '../components/Badges.jsx';
import { LoadingBlock } from '../components/Loading.jsx';
import { TRENDING_WINDOWS } from '../utils/constants.js';
import { formatDateTime, formatRelativeTime } from '../utils/format.js';

const MAX_TOPICS = 15;

function TopicRow({ topic, rank, maxScore, expanded, onToggle }) {
  const pct = maxScore > 0 ? Math.max(6, Math.round((topic.score / maxScore) * 100)) : 0;
  return (
    <article className="card overflow-hidden border-t border-rule transition-colors hover:border-bbc-red dark:border-t-bbc-red dark:hover:border-red-400">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-start gap-4 p-5 text-left"
      >
        <span className="w-8 shrink-0 font-serif text-[28px] font-bold leading-none tabular-nums text-accent-600 dark:text-accent-300">
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[19px] font-semibold leading-snug text-slate-900 dark:text-white">{topic.topic}</h3>
            <CategoryBadge category={topic.category} />
            {topic.latest_at ? (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400" title={formatDateTime(topic.latest_at)}>
                latest {formatRelativeTime(topic.latest_at)}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {topic.article_count} article{topic.article_count === 1 ? '' : 's'} across {topic.publisher_count} publisher
            {topic.publisher_count === 1 ? '' : 's'}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-xl bg-white/70 dark:bg-white/10">
              <div className="h-full rounded-xl bg-accent-600" style={{ width: `${pct}%` }} />
            </div>
            <span className="w-16 text-right font-mono text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              score {topic.score.toFixed(1)}
            </span>
          </div>
        </div>
        <span className="mt-1 shrink-0 text-slate-400">
          {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </span>
      </button>

      {expanded ? (
        <div className="border-t border-rule bg-white/55 px-5 py-4 dark:border-white/10 dark:bg-white/5">
          {topic.publishers?.length ? (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.055em] text-slate-500 dark:text-slate-400">
                Publishers
              </span>
              {topic.publishers.map((publisher) => (
                <span key={publisher} className="chip border border-rule bg-white/70 text-[11px] font-medium normal-case text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                  {publisher}
                </span>
              ))}
            </div>
          ) : null}
          <ul className="space-y-2.5">
            {topic.articles.map((article) => (
              <li key={article.id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium leading-snug text-slate-800 hover:text-accent-700 dark:text-slate-100 dark:hover:text-accent-300"
                  >
                    {article.title}
                  </a>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {article.publisher} · {formatDateTime(article.published_at)}
                  </p>
                </div>
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 shrink-0 text-slate-400 transition-colors hover:text-accent-600 dark:hover:text-accent-400"
                  aria-label={`Open “${article.title}” at ${article.publisher}`}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </li>
            ))}
          </ul>
          <Link
            to={`/explore?q=${encodeURIComponent(topic.topic)}`}
            className="btn-secondary mt-4 px-3 py-1.5 text-xs"
          >
            <Search className="h-3.5 w-3.5" /> Explore related coverage
          </Link>
        </div>
      ) : null}
    </article>
  );
}

export default function TrendingPage() {
  const [windowHours, setWindowHours] = useState(24);
  const [expandedTopic, setExpandedTopic] = useState(null);
  const trending = useApi(() => api.getTrending({ window_hours: windowHours, limit: MAX_TOPICS }), [windowHours]);

  useEffect(() => {
    setExpandedTopic(null);
  }, [windowHours]);

  const topics = trending.data?.topics || [];
  const maxScore = useMemo(() => Math.max(0, ...topics.map((t) => t.score || 0)), [topics]);
  const activeWindow = TRENDING_WINDOWS.find((w) => w.hours === windowHours);

  return (
    <div>
      <PageHeader
        eyebrow="Trending Topics"
        icon={TrendingUp}
        title="What the news cycle is talking about"
        description="Topics are extracted from recent headlines, summaries and full article text when available, then ranked by article volume, how many different publishers are covering them, and how quickly they are accelerating. Expand a topic to see the underlying reports."
        actions={
          <div className="inline-flex rounded-full border border-white/60 bg-white/70 p-1 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/5" role="group" aria-label="Trending time window">
            {TRENDING_WINDOWS.map((option) => (
              <button
                key={option.hours}
                type="button"
                onClick={() => setWindowHours(option.hours)}
                aria-pressed={windowHours === option.hours}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  windowHours === option.hours
                    ? 'bg-bbc-red text-white shadow-sm'
                    : 'text-ink-500 hover:text-bbc-red dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule pb-4 text-sm text-slate-600 dark:border-white/10 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <Flame className="h-4 w-4 text-accent-600 dark:text-accent-300" />
          <strong className="font-semibold text-slate-900 dark:text-white">{topics.length}</strong> trending topic
          {topics.length === 1 ? '' : 's'} in the last {activeWindow?.label || `${windowHours} hours`}
        </span>
        {trending.data?.generated_at ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Clock3 className="h-3.5 w-3.5" /> computed {formatRelativeTime(trending.data.generated_at)}
          </span>
        ) : null}
      </div>

      {trending.error ? (
        <ErrorState error={trending.error} onRetry={trending.refetch} title="Could not load trending topics" />
      ) : trending.loading && !trending.data ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card p-5">
              <LoadingBlock lines={3} />
            </div>
          ))}
        </div>
      ) : topics.length ? (
        <div className={`space-y-4 ${trending.loading ? 'opacity-60 transition-opacity' : ''}`}>
          {topics.map((topic, index) => (
            <TopicRow
              key={topic.topic}
              topic={topic}
              rank={index + 1}
              maxScore={maxScore}
              expanded={expandedTopic === topic.topic}
              onToggle={() => setExpandedTopic((current) => (current === topic.topic ? null : topic.topic))}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Flame}
          title={`No trending topics in the last ${activeWindow?.label || `${windowHours} hours`}`}
          description="Try a wider time window, or run a collection sweep. Trending picks up automatically once articles with recent publication dates are available."
          action={
            windowHours < 168 ? (
              <button type="button" onClick={() => setWindowHours(168)} className="btn-secondary">
                Widen to 7 days
              </button>
            ) : (
              <Link to="/settings" className="btn-primary">
                Open Settings
              </Link>
            )
          }
        />
      )}

      <div className="mt-6 flex items-start gap-2.5 border border-rule border-l-4 border-l-ink-900 bg-white/55 px-4 py-3 text-xs leading-relaxed text-slate-500 dark:border-white/10 dark:border-l-slate-200 dark:bg-white/5 dark:text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Trending is a statistical reading of the collected sample, not a claim about the world. Scores reward breadth of coverage across
          publishers and recency; generic news vocabulary is filtered out. {' '}
          <Link to="/explore" className="inline-flex items-center gap-0.5 font-medium text-accent-700 hover:underline dark:text-accent-300">
            <Newspaper className="h-3 w-3" /> Explore matching coverage <ArrowUpRight className="h-3 w-3" />
          </Link>
        </p>
      </div>
    </div>
  );
}
