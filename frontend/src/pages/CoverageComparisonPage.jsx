import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  GitCompareArrows,
  Info,
  Layers,
  Newspaper,
  Scale,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import PageHeader from '../components/PageHeader.jsx';
import EventCard, { EventCardSkeleton } from '../components/EventCard.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { LoadingBlock } from '../components/Loading.jsx';
import { formatDateTime, formatNumber } from '../utils/format.js';

function SectionCard({ icon: Icon, title, subtitle, count, children, tone = 'default' }) {
  const tones = {
    default: 'border-slate-200 dark:border-white/10',
    green: 'border-emerald-500/30',
    violet: 'border-violet-500/30',
    amber: 'border-amber-500/30',
  };
  return (
    <section className={`card border-t border-rule p-5 dark:border-t-bbc-red sm:p-6 ${tones[tone]}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[20px] font-semibold leading-tight text-slate-900 dark:text-white">
            <Icon className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" /> {title}
            {typeof count === 'number' ? (
              <span className="rounded-xl bg-white/70 px-2 py-0.5 font-sans text-xs font-semibold tabular-nums text-slate-600 dark:bg-white/10 dark:text-slate-300">
                {count}
              </span>
            ) : null}
          </h2>
          {subtitle ? <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function ComparisonView({ eventId }) {
  const comparison = useApi(() => api.getComparison(eventId), [eventId]);

  if (comparison.error) {
    if (comparison.error.status === 404) {
      return (
        <EmptyState
          icon={GitCompareArrows}
          title="Event not found"
          description="The event you tried to compare no longer exists. It may have been rebuilt during the latest collection sweep."
          action={
            <Link to="/comparison" className="btn-primary">
              <ArrowLeft className="h-4 w-4" /> Pick another event
            </Link>
          }
        />
      );
    }
    return <ErrorState error={comparison.error} onRetry={comparison.refetch} title="Could not build coverage comparison" />;
  }

  if (comparison.loading && !comparison.data) {
    return (
      <div className="space-y-5">
        <div className="card p-6">
          <LoadingBlock lines={3} />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="card p-6">
            <LoadingBlock lines={6} />
          </div>
          <div className="card p-6">
            <LoadingBlock lines={6} />
          </div>
        </div>
      </div>
    );
  }

  const c = comparison.data;
  if (!c) return null;

  const maxArticles = Math.max(1, ...c.publishers.map((p) => p.article_count));
  const hasDiffering = c.differing_accounts?.length > 0;

  return (
    <div className={`space-y-5 ${comparison.loading ? 'opacity-60 transition-opacity' : ''}`}>
      {/* Header */}
      <section className="card overflow-hidden border-t-2 border-t-bbc-red">
        <div className="border-b border-rule p-6 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="story-kicker inline-flex items-center gap-1.5">
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" /> Cross-media comparison
            </span>
            <span className="ml-auto font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Generated {formatDateTime(c.generated_at)}
            </span>
          </div>
          <h1 className="mt-3 max-w-4xl text-[28px] font-bold leading-[1.12] tracking-[-0.012em] text-slate-900 dark:text-white sm:text-[36px]">
            {c.title}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Newspaper className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" />
              <strong className="font-semibold text-slate-900 dark:text-white">{c.publishers.length}</strong> publisher
              {c.publishers.length === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" />
              <strong className="font-semibold text-slate-900 dark:text-white">
                {c.publishers.reduce((sum, p) => sum + p.article_count, 0)}
              </strong>{' '}
              reports
            </span>
            <Link
              to={`/events/${c.event_id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent-700 hover:underline dark:text-accent-300"
            >
              Open event cluster <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="flex items-start gap-2.5 bg-white/55 px-5 py-3.5 text-xs leading-relaxed text-slate-600 dark:bg-white/5 dark:text-slate-300">
          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <p>{c.disclaimer}</p>
        </div>
      </section>

      {/* Coverage per publisher */}
      <SectionCard
        icon={Users}
        title="Who covered it, and how much"
        subtitle="Report volume per publisher in this cluster, with framing keywords that appear more often in their coverage than in others'."
      >
        <div className="space-y-4">
          {c.publishers.map((publisher) => (
            <div key={publisher.source_id} className="border border-rule border-l-4 border-l-ink-900 p-4 dark:border-white/10 dark:border-l-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{publisher.source_name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {publisher.country}
                    {publisher.first_reported_at ? ` · first report ${formatDateTime(publisher.first_reported_at)}` : ''}
                  </p>
                </div>
                <span className="chip bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200">
                  {publisher.article_count} report{publisher.article_count === 1 ? '' : 's'}
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-xl bg-white/70 dark:bg-white/10">
                <div
                  className="h-full rounded-xl bg-accent-600"
                  style={{ width: `${Math.round((publisher.article_count / maxArticles) * 100)}%` }}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                {publisher.framing_keywords?.length ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <Tag className="h-3 w-3" /> Distinctive terms
                    </span>
                    {publisher.framing_keywords.map((keyword) => (
                      <span key={keyword} className="chip border border-rule bg-white/55 text-ink-700 dark:border-white/15 dark:bg-white/10 dark:text-slate-300">
                        {keyword}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">No strongly distinctive terms in this sample.</span>
                )}
              </div>
              <ul className="mt-3 space-y-1.5">
                {publisher.articles.map((article) => (
                  <li key={article.id} className="text-sm">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-start gap-1.5 leading-snug text-slate-700 hover:text-accent-700 dark:text-slate-200 dark:hover:text-accent-300"
                    >
                      <span>{article.title}</span>
                      <ExternalLink className="mt-1 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" />
                    </a>
                    <span className="ml-1 text-xs text-slate-400 dark:text-slate-500">· {formatDateTime(article.published_at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Common topics */}
      {c.common_topics?.length ? (
        <SectionCard
          icon={Sparkles}
          title="Topics everyone is talking about"
          subtitle="Terms that appear across at least two publishers' coverage of this event."
        >
          <div className="flex flex-wrap gap-2">
            {c.common_topics.map((topic) => (
              <span
                key={topic.term}
                className="inline-flex items-center gap-2 rounded-xl border border-rule bg-white/70 px-3 py-1.5 text-sm dark:border-white/15 dark:bg-white/5"
                title={`Mentioned by ${topic.publishers.join(', ')}`}
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">{topic.term}</span>
                <span className="rounded-xl bg-bbc-red-tint px-1.5 py-0.5 text-[10px] font-bold text-accent-700 dark:bg-red-500/15 dark:text-accent-300">
                  {topic.publisher_count} pub · {topic.article_count} art
                </span>
              </span>
            ))}
          </div>
        </SectionCard>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Shared claims */}
        <SectionCard
          icon={CheckCircle2}
          title="Shared claims"
          subtitle="Statements that appear in the coverage of more than one publisher — the common ground."
          count={c.shared_claims?.length || 0}
          tone="green"
        >
          {c.shared_claims?.length ? (
            <ul className="space-y-3">
              {c.shared_claims.map((claim, index) => (
                <li key={index} className="border border-emerald-600/25 border-l-4 border-l-emerald-600 bg-emerald-50/50 p-3.5 dark:border-emerald-500/25 dark:border-l-emerald-500 dark:bg-emerald-500/[0.05]">
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{claim.text}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {claim.publishers.map((publisher) => (
                      <span key={publisher} className="chip border border-rule bg-white/70 text-[11px] font-medium normal-case text-slate-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                        {publisher}
                      </span>
                    ))}
                    {claim.sources?.map((source) => (
                      <a
                        key={source.article_id}
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-accent-700 hover:underline dark:text-accent-300"
                      >
                        {source.publisher} <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No closely matching statements were found across publishers in this sample. Coverage may describe different aspects of the
              event.
            </p>
          )}
        </SectionCard>

        {/* Exclusive claims */}
        <SectionCard
          icon={Newspaper}
          title="Single-publisher claims"
          subtitle="Details reported by only one publisher in the collected sample. Absence elsewhere is not evidence that a claim is wrong — only that it was not corroborated here."
          count={c.exclusive_claims?.length || 0}
          tone="violet"
        >
          {c.exclusive_claims?.length ? (
            <ul className="space-y-3">
              {c.exclusive_claims.map((claim, index) => (
                <li key={index} className="border border-violet-600/25 border-l-4 border-l-violet-600 bg-violet-50/50 p-3.5 dark:border-violet-500/25 dark:border-l-violet-500 dark:bg-violet-500/[0.05]">
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{claim.text}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-semibold text-violet-800 dark:text-violet-300">{claim.publisher}</span>
                    <a
                      href={claim.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-medium text-accent-700 hover:underline dark:text-accent-300"
                    >
                      Open report <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  {claim.note ? <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{claim.note}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Every significant claim in this sample was reported by more than one publisher.
            </p>
          )}
        </SectionCard>
      </div>

      {/* Differing accounts */}
      <SectionCard
        icon={AlertTriangle}
        title="Where accounts differ"
        subtitle="Sentences that talk about the same thing but disagree on a number or a negation. These are highlighted for verification — NewsScope AI does not decide which account is correct."
        count={c.differing_accounts?.length || 0}
        tone="amber"
      >
        {hasDiffering ? (
          <div className="space-y-4">
            {c.differing_accounts.map((item, index) => (
              <div key={index} className="border border-amber-600/25 border-l-4 border-l-amber-600 bg-amber-50/50 p-4 dark:border-amber-500/25 dark:border-l-amber-500 dark:bg-amber-500/[0.05]">
                <div className="mb-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                    Topic terms:
                  </span>
                  {item.topic_terms.map((term) => (
                    <span key={term} className="chip bg-amber-500/15 text-amber-800 dark:text-amber-200">
                      {term}
                    </span>
                  ))}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {item.accounts.map((account) => (
                    <a
                      key={`${account.article_id}-${account.text.slice(0, 20)}`}
                      href={account.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block rounded-xl border border-rule bg-white p-3 transition-colors hover:border-amber-500 dark:border-white/10 dark:bg-white/5 dark:hover:border-amber-500/60"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{account.publisher}</span>
                        <ExternalLink className="h-3 w-3 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-300" />
                      </div>
                      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{account.text}</p>
                    </a>
                  ))}
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {item.note}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No conflicting figures or negations were detected in the comparable sentences of this sample.
          </p>
        )}
      </SectionCard>

      {/* Timeline */}
      <SectionCard
        icon={Clock3}
        title="Publication timeline"
        subtitle="When each publisher filed their report, in chronological order."
        count={c.timeline?.length || 0}
      >
        {c.timeline?.length ? (
          <ol className="relative space-y-4 border-l border-slate-200 pl-5 dark:border-white/10">
            {c.timeline.map((item) => (
              <li key={`${item.article_id}-${item.published_at}`} className="relative">
                <span className="absolute -left-[27px] top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-accent-600 dark:border-white/60" />
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-accent-700 dark:text-accent-300">
                    {item.publisher}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{formatDateTime(item.published_at)}</span>
                </div>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex items-start gap-1.5 text-sm font-medium leading-snug text-slate-800 hover:text-accent-700 dark:text-slate-100 dark:hover:text-accent-300"
                >
                  {item.title} <ExternalLink className="mt-1 h-3 w-3 shrink-0 opacity-60" />
                </a>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">No timeline entries available.</p>
        )}
      </SectionCard>

      {c.entities?.length ? (
        <section className="card p-5">
          <p className="section-title mb-2">People, places and organisations mentioned</p>
          <div className="flex flex-wrap gap-1.5">
            {c.entities.map((entity) => (
              <span key={entity} className="chip bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200">
                {entity}
              </span>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function EventPicker() {
  const navigate = useNavigate();
  const [sort, setSort] = useState('publishers');
  const events = useApi(() => api.listEvents({ page: 1, page_size: 30, sort, min_publishers: 2 }), [sort]);

  return (
    <div>
      {events.error ? (
        <ErrorState error={events.error} onRetry={events.refetch} title="Could not load events to compare" />
      ) : events.loading && !events.data ? (
        <div className="grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <EventCardSkeleton key={index} />
          ))}
        </div>
      ) : events.data?.items?.length ? (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3 dark:border-white/10">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              <strong className="font-semibold text-slate-900 dark:text-white">{formatNumber(events.data.total)}</strong>{' '}
              corroborated event{events.data.total === 1 ? '' : 's'} available for comparison
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              Sort by
              <select value={sort} onChange={(event) => setSort(event.target.value)} className="input w-auto py-1.5 text-xs">
                <option value="publishers">Most publishers</option>
                <option value="articles">Most reports</option>
                <option value="latest">Most recent</option>
              </select>
            </label>
          </div>
          <div className={`grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3 ${events.loading ? 'opacity-60 transition-opacity' : ''}`}>
            {events.data.items.map((event) => (
              <div key={event.id} className="relative">
                <EventCard event={event} showCompare={false} />
                <button
                  type="button"
                  onClick={() => navigate(`/comparison/${event.id}`)}
                  className="btn-primary mt-3 w-full"
                >
                  <GitCompareArrows className="h-4 w-4" /> Compare coverage
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          icon={GitCompareArrows}
          title="No multi-publisher events to compare yet"
          description="Coverage comparison becomes available once at least two publishers have reported the same event. That happens automatically as collection sweeps run."
        />
      )}
    </div>
  );
}

export default function CoverageComparisonPage() {
  const { eventId } = useParams();

  if (eventId) {
    return (
      <div>
        <div className="mb-4">
          <Link to="/comparison" className="btn-ghost -ml-2">
            <ArrowLeft className="h-4 w-4" /> Choose a different event
          </Link>
        </div>
        <ComparisonView eventId={eventId} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Coverage Comparison"
        icon={GitCompareArrows}
        title="How different newsrooms told the same story"
        description="Pick a corroborated event to see what every publisher reported, which claims are shared or single-sourced, where figures or negations disagree, and the order stories broke. The comparison describes differences in wording and reporting — it never scores or labels publishers."
      />
      <EventPicker />
    </div>
  );
}
