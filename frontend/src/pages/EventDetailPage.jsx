import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BrainCircuit,
  Clock3,
  ExternalLink,
  GitCompareArrows,
  Info,
  Layers,
  Newspaper,
  Sparkles,
  Tag,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import ArticleCard, { ArticleCardSkeleton } from '../components/ArticleCard.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { CategoryBadge } from '../components/Badges.jsx';
import { LoadingBlock } from '../components/Loading.jsx';
import { formatDateTime, formatModelName, formatNumber, formatRelativeTime } from '../utils/format.js';

function MetaItem({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-600 dark:text-accent-400" aria-hidden="true" />
      <div>
        <dt className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">{label}</dt>
        <dd className="mt-1 font-serif text-[17px] font-semibold leading-snug text-slate-900 dark:text-white">{value}</dd>
      </div>
    </div>
  );
}

export default function EventDetailPage() {
  const { eventId } = useParams();
  const event = useApi(() => api.getEvent(eventId), [eventId]);
  const [briefArticle, setBriefArticle] = useState(null);

  if (event.error) {
    if (event.error.status === 404) {
      return (
        <EmptyState
          icon={Layers}
          title="Event cluster not found"
          description="This cluster may have been merged or rebuilt during the latest collection sweep."
          action={
            <Link to="/events" className="btn-primary">
              <ArrowLeft className="h-4 w-4" /> Back to event clusters
            </Link>
          }
        />
      );
    }
    return (
      <div>
        <Link to="/events" className="btn-ghost mb-4 -ml-2">
          <ArrowLeft className="h-4 w-4" /> All events
        </Link>
        <ErrorState error={event.error} onRetry={event.refetch} title="Could not load event cluster" />
      </div>
    );
  }

  if (event.loading && !event.data) {
    return (
      <div>
        <div className="mb-5 h-5 w-32 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
        <div className="card mb-5 space-y-3 p-6">
          <div className="h-5 w-24 animate-pulse rounded-full bg-slate-200 dark:bg-ink-700" />
          <div className="h-8 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-ink-700" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-ink-700" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <ArticleCardSkeleton key={index} />
          ))}
        </div>
      </div>
    );
  }

  const e = event.data;
  if (!e) return null;

  const summary = e.summary;
  const spanHours = Math.max(
    0,
    Math.round((new Date(e.last_updated_at).getTime() - new Date(e.first_reported_at).getTime()) / 36e5),
  );
  const uniqueSources = [];
  const seenSources = new Set();
  e.articles.forEach((article) => {
    if (!seenSources.has(article.source.id)) {
      seenSources.add(article.source.id);
      uniqueSources.push(article.source);
    }
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/events" className="btn-ghost -ml-2">
          <ArrowLeft className="h-4 w-4" /> All event clusters
        </Link>
        <Link to={`/comparison/${e.id}`} className="btn-primary">
          <GitCompareArrows className="h-4 w-4" /> Compare coverage
        </Link>
      </div>

      {/* Event header */}
      <section className="card mb-8 overflow-hidden border-t-2 border-t-bbc-red">
        <div className="border-b border-rule p-6 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="story-kicker">Event cluster #{e.id}</span>
            <CategoryBadge category={e.category} />
            <span className="ml-auto font-mono text-[11px] text-slate-500 dark:text-slate-400" title={formatDateTime(e.last_updated_at)}>
              Updated {formatRelativeTime(e.last_updated_at)}
            </span>
          </div>
          <h1 className="mt-3 max-w-4xl text-[28px] font-bold leading-[1.12] tracking-[-0.012em] text-slate-900 dark:text-white sm:text-[36px]">
            {e.title}
          </h1>
          {e.description ? (
            <p className="mt-3 max-w-3xl font-serif text-[16px] leading-[1.55] text-slate-600 dark:text-slate-300">{e.description}</p>
          ) : null}
        </div>
        <dl className="grid grid-cols-2 gap-5 p-5 sm:grid-cols-4">
          <MetaItem icon={Newspaper} label="Reports" value={formatNumber(e.article_count)} />
          <MetaItem icon={Tag} label="Publishers" value={formatNumber(e.publisher_count)} />
          <MetaItem
            icon={Clock3}
            label="Coverage span"
            value={spanHours >= 48 ? `${Math.round(spanHours / 24)} days` : `${spanHours} hours`}
          />
          <MetaItem icon={Clock3} label="First reported" value={formatDateTime(e.first_reported_at)} />
        </dl>
      </section>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1fr_1.05fr] xl:grid-cols-[0.95fr_1.05fr]">
        {/* Left: AI synthesis */}
        <div className="space-y-8">
          <section className="card border-t border-rule p-5 dark:border-t-bbc-red sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[22px] font-semibold leading-tight text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" /> AI event synthesis
              </h2>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {summary?.sources?.length ? (
                  <span className="chip border border-rule bg-white/55 text-[10px] font-medium normal-case text-ink-500 dark:border-white/15 dark:text-slate-400">
                    {summary.full_text_sources || 0}/{summary.sources.length} reports with full article text
                  </span>
                ) : null}
                {summary?.generated_by ? (
                  <span className="chip border border-rule bg-white/55 text-[10px] font-medium normal-case text-ink-500 dark:border-white/15 dark:text-slate-400">
                    {formatModelName(summary.generated_by)}
                  </span>
                ) : null}
              </div>
            </div>

            {event.loading ? (
              <LoadingBlock lines={5} />
            ) : summary ? (
              <>
                <div className="mt-4 border border-rule border-l-4 border-l-bbc-red bg-white/55 p-4 dark:border-white/10 dark:border-l-bbc-red dark:bg-white/5">
                  <p className="whitespace-pre-line font-serif text-[16px] leading-[1.65] text-slate-800 dark:text-slate-200">{summary.overview}</p>
                  {summary.sources?.length ? (
                    <p className="mt-3 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-white/10 dark:text-slate-400">
                      Grounded in {summary.sources.length} collected report{summary.sources.length === 1 ? '' : 's'} —{' '}
                      {summary.full_text_sources
                        ? `${summary.full_text_sources} include full article text (extracted publicly or supplied in the publisher's RSS feed); the rest use publisher-provided summaries and headlines.`
                        : 'none had full article text, so this synthesis uses publisher-provided summaries and headlines.'}
                    </p>
                  ) : null}
                </div>

                {summary.key_developments?.length ? (
                  <div className="mt-5">
                    <p className="section-title mb-3">Key developments</p>
                    <ol className="relative space-y-4 border-l border-slate-200 pl-5 dark:border-white/10">
                      {summary.key_developments.map((item, index) => (
                        <li key={`${item.article_id}-${index}`} className="relative">
                          <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-accent-500 dark:border-white/60" />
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
                              Source <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}

                {summary.entities?.length ? (
                  <div className="mt-5">
                    <p className="section-title mb-2">Entities across coverage</p>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.entities.map((entity) => (
                        <Link
                          key={entity}
                          to={`/explore?q=${encodeURIComponent(entity)}`}
                          className="chip border border-rule bg-white/70 font-medium normal-case text-slate-700 transition-colors hover:border-bbc-red hover:text-accent-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:border-red-400 dark:hover:text-accent-300"
                        >
                          {entity}
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="mt-5 flex items-start gap-2 border-t border-rule pt-3 text-xs leading-relaxed text-slate-500 dark:border-white/10 dark:text-slate-400">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <p>{summary.caveats}</p>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">No synthesis is available for this cluster.</p>
            )}
          </section>

          {uniqueSources.length ? (
            <section className="card border-t border-rule p-5 dark:border-t-bbc-red">
              <h2 className="mb-3 flex items-center gap-2 text-[19px] font-semibold leading-tight text-slate-900 dark:text-white">
                <BrainCircuit className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" /> Publishers covering this event
              </h2>
              <ul className="space-y-2.5">
                {uniqueSources.map((source) => {
                  const count = e.articles.filter((a) => a.source.id === source.id).length;
                  return (
                    <li key={source.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800 dark:text-slate-100">{source.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{source.country}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {count} report{count === 1 ? '' : 's'}
                        </span>
                        <a
                          href={source.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-400 transition-colors hover:text-accent-600 dark:hover:text-accent-400"
                          aria-label={`Open ${source.name} website`}
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </div>

        {/* Right: reports */}
        <div>
          <div className="mb-5 flex items-end justify-between gap-3 border-t border-rule pt-3 dark:border-t-bbc-red">
            <div>
              <p className="story-kicker">From every newsroom</p>
              <h2 className="mt-1 text-[24px] font-bold leading-tight text-slate-900 dark:text-white">
                Reports in this cluster ({e.articles.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Ordered by publication time. Every card links to the original publisher.
              </p>
            </div>
          </div>
          {e.articles.length ? (
            <div className="space-y-4">
              {e.articles.map((article) => (
                <ArticleCard key={article.id} article={article} onOpenBrief={setBriefArticle} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Newspaper}
              title="No reports attached"
              description="This cluster currently has no linked articles. Re-run the clustering job from Settings → Admin tools."
            />
          )}
        </div>
      </div>

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </div>
  );
}
