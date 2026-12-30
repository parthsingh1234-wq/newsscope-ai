import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, GitCompareArrows, Layers, Newspaper } from 'lucide-react';
import { CategoryBadge } from './Badges.jsx';
import { formatDateTime, formatRelativeTime } from '../utils/format.js';

export default function EventCard({ event, showCompare = true }) {
  if (!event) return null;
  const spanHours = Math.max(
    0,
    Math.round((new Date(event.last_updated_at).getTime() - new Date(event.first_reported_at).getTime()) / 36e5),
  );
  return (
    <article className="card-solid group flex h-full min-w-0 flex-col p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-glass dark:hover:border-white/20 dark:hover:shadow-glass-dark">
      <div className="flex flex-wrap items-center gap-2">
        <CategoryBadge category={event.category} />
        <span
          className="ml-auto font-mono text-[11px] font-medium tracking-[0.02em] text-ink-muted dark:text-slate-400"
          title={formatDateTime(event.last_updated_at)}
        >
          {formatRelativeTime(event.last_updated_at)}
        </span>
      </div>

      <h3 className="mt-2.5 text-balance font-display text-[20px] font-semibold leading-[1.28] tracking-[-0.015em] text-ink dark:text-white">
        <Link
          to={`/events/${event.id}`}
          className="transition-colors hover:text-bbc-red dark:hover:text-red-300"
        >
          {event.title}
        </Link>
      </h3>
      {event.description ? (
        <p className="mt-2 line-clamp-2 text-pretty text-[14px] leading-[1.55] text-ink-muted dark:text-slate-300">
          {event.description}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-3 divide-x divide-rule rounded-xl border border-rule bg-white/55 py-3 text-center dark:divide-white/10 dark:border-white/10 dark:bg-white/5">
        <div className="px-2">
          <dt className="flex items-center justify-center gap-1 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-muted dark:text-slate-400">
            <Layers className="h-3 w-3" /> Reports
          </dt>
          <dd className="mt-1 font-display text-[22px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink dark:text-white">
            {event.article_count}
          </dd>
        </div>
        <div className="px-2">
          <dt className="flex items-center justify-center gap-1 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-muted dark:text-slate-400">
            <Newspaper className="h-3 w-3" /> Publishers
          </dt>
          <dd className="mt-1 font-display text-[22px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink dark:text-white">
            {event.publisher_count}
          </dd>
        </div>
        <div className="px-2">
          <dt className="flex items-center justify-center gap-1 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-muted dark:text-slate-400">
            <Clock3 className="h-3 w-3" /> Span
          </dt>
          <dd className="mt-1 font-display text-[22px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink dark:text-white">
            {spanHours >= 24 ? `${Math.round(spanHours / 24)}d` : `${spanHours}h`}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <Link to={`/events/${event.id}`} className="btn-primary min-h-[36px] px-3.5 py-2 text-xs">
          Open event cluster <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {showCompare ? (
          <Link to={`/comparison/${event.id}`} className="btn-secondary min-h-[36px] px-3.5 py-2 text-xs">
            <GitCompareArrows className="h-3.5 w-3.5" /> Compare coverage
          </Link>
        ) : null}
      </div>
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="card-solid flex h-full animate-pulse flex-col gap-3 p-5" role="status" aria-label="Loading event">
      <div className="h-3 w-24 rounded-full bg-slate-900/10 dark:bg-white/10" />
      <div className="mt-1 h-6 w-11/12 rounded-lg bg-slate-900/10 dark:bg-white/10" />
      <div className="h-6 w-2/3 rounded-lg bg-slate-900/10 dark:bg-white/10" />
      <div className="mt-2 h-16 w-full rounded-xl border border-rule bg-slate-900/5 dark:border-white/10 dark:bg-white/5" />
      <div className="mt-1 h-9 w-44 rounded-full bg-slate-900/10 dark:bg-white/10" />
    </div>
  );
}
