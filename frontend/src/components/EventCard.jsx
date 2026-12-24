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
    <article className="card flex h-full flex-col p-5 transition-colors hover:border-accent-300 dark:hover:border-accent-500/50">
      <div className="flex items-center gap-2">
        <CategoryBadge category={event.category} />
        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400" title={formatDateTime(event.last_updated_at)}>
          {formatRelativeTime(event.last_updated_at)}
        </span>
      </div>

      <h3 className="mt-3 text-lg font-semibold leading-snug text-slate-900 dark:text-white">
        <Link to={`/events/${event.id}`} className="transition-colors hover:text-accent-600 dark:hover:text-accent-400">
          {event.title}
        </Link>
      </h3>
      {event.description ? (
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{event.description}</p>
      ) : null}

      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center dark:bg-ink-850/70">
        <div>
          <dt className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Layers className="h-3 w-3" /> Reports
          </dt>
          <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-white">{event.article_count}</dd>
        </div>
        <div>
          <dt className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Newspaper className="h-3 w-3" /> Publishers
          </dt>
          <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-white">{event.publisher_count}</dd>
        </div>
        <div>
          <dt className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <Clock3 className="h-3 w-3" /> Span
          </dt>
          <dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {spanHours >= 24 ? `${Math.round(spanHours / 24)}d` : `${spanHours}h`}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
        <Link to={`/events/${event.id}`} className="btn-primary px-3 py-1.5 text-xs">
          Open event cluster <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        {showCompare ? (
          <Link to={`/comparison/${event.id}`} className="btn-secondary px-3 py-1.5 text-xs">
            <GitCompareArrows className="h-3.5 w-3.5" /> Compare coverage
          </Link>
        ) : null}
      </div>
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="card animate-pulse p-5" role="status" aria-label="Loading event">
      <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-ink-700" />
      <div className="mt-4 h-5 w-11/12 rounded bg-slate-200 dark:bg-ink-700" />
      <div className="mt-2 h-5 w-2/3 rounded bg-slate-200 dark:bg-ink-700" />
      <div className="mt-5 h-16 w-full rounded-lg bg-slate-200 dark:bg-ink-700" />
      <div className="mt-4 h-8 w-44 rounded-lg bg-slate-200 dark:bg-ink-700" />
    </div>
  );
}
