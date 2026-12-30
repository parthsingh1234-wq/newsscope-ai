import { useEffect, useState } from 'react';
import { Layers, Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import PageHeader from '../components/PageHeader.jsx';
import EventCard, { EventCardSkeleton } from '../components/EventCard.jsx';
import Pagination from '../components/Pagination.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { formatNumber } from '../utils/format.js';
import { CATEGORY_OPTIONS } from '../utils/constants.js';

const SORT_OPTIONS = [
  { value: 'latest', label: 'Most recently updated' },
  { value: 'publishers', label: 'Most publishers' },
  { value: 'articles', label: 'Most reports' },
];

export default function EventClustersPage() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('latest');
  const [minPublishers, setMinPublishers] = useState('2');

  const events = useApi(
    () =>
      api.listEvents({
        page,
        page_size: 12,
        q: appliedQ || undefined,
        category: category || undefined,
        sort,
        min_publishers: minPublishers || undefined,
      }),
    [page, appliedQ, category, sort, minPublishers],
  );

  useEffect(() => {
    setPage(1);
  }, [appliedQ, category, sort, minPublishers]);

  const submitSearch = (event) => {
    event.preventDefault();
    setAppliedQ(q.trim());
    setPage(1);
  };

  const reset = () => {
    setQ('');
    setAppliedQ('');
    setCategory('');
    setSort('latest');
    setMinPublishers('2');
    setPage(1);
  };

  const hasFilters = Boolean(appliedQ || category || minPublishers !== '2' || sort !== 'latest');

  return (
    <div>
      <PageHeader
        eyebrow="Event Clusters"
        icon={Layers}
        title="One story, many newsrooms"
        description="Articles about the same real-world event are grouped into a single cluster using semantic similarity, publication time, shared named entities and a two-publisher minimum. Open a cluster to see every report, or compare how publishers covered it."
      >
        <div className="grid gap-x-6 gap-y-4 border-t border-rule pt-4 dark:border-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: '1', title: 'Embed & cluster', text: 'Headlines, summaries and article text when available are vectorised, then grouped with agglomerative cosine clustering.' },
            { step: '2', title: 'Validate', text: 'A 72-hour window, entity overlap and centroid checks split stories that only share vocabulary.' },
            { step: '3', title: 'Corroborate', text: 'Only clusters with 2+ articles from 2+ publishers become events; syndicated copies attach to the original.' },
            { step: '4', title: 'Understand', text: 'Each event gets a cited summary and a side-by-side coverage comparison.' },
          ].map((item) => (
            <div key={item.step} className="flex gap-3">
              <span className="font-serif text-[26px] font-bold leading-none text-accent-600 dark:text-accent-300" aria-hidden="true">
                {item.step}
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </PageHeader>

      <div className="card mb-6 border-t border-rule p-4 dark:border-t-bbc-red">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
          <form onSubmit={submitSearch} className="relative flex-1" role="search">
            <span className="label">Find an event</span>
            <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search event titles and descriptions…"
              className="input pl-9 pr-20"
              aria-label="Search events"
            />
            <button type="submit" className="btn-secondary absolute right-1.5 top-[30px] px-2.5 py-1 text-xs">
              Search
            </button>
          </form>

          <label className="block w-full xl:w-52">
            <span className="label">Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="input">
              <option value="">All categories</option>
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="block w-full xl:w-52">
            <span className="label">Sort by</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)} className="input">
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block w-full xl:w-40">
            <span className="label">Min. publishers</span>
            <select value={minPublishers} onChange={(event) => setMinPublishers(event.target.value)} className="input">
              <option value="2">2+ (corroborated)</option>
              <option value="1">Any cluster</option>
              <option value="3">3+ publishers</option>
              <option value="4">4+ publishers</option>
            </select>
          </label>

          {hasFilters ? (
            <button type="button" onClick={reset} className="btn-ghost xl:mb-0.5">
              <X className="h-4 w-4" /> Reset
            </button>
          ) : null}
        </div>
      </div>

      {events.data && !events.loading ? (
        <p className="mb-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <SlidersHorizontal className="h-4 w-4 text-slate-400" />
          <span>
            <strong className="font-semibold text-slate-900 dark:text-white">{formatNumber(events.data.total)}</strong>{' '}
            event cluster{events.data.total === 1 ? '' : 's'}
            {appliedQ ? (
              <>
                {' '}
                matching “<strong className="font-semibold text-slate-900 dark:text-white">{appliedQ}</strong>”
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      {events.error ? (
        <ErrorState error={events.error} onRetry={events.refetch} title="Could not load event clusters" />
      ) : events.loading && !events.data ? (
        <div className="grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <EventCardSkeleton key={index} />
          ))}
        </div>
      ) : events.data?.items?.length ? (
        <>
          <div className={`grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3 ${events.loading ? 'opacity-60 transition-opacity' : ''}`}>
            {events.data.items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
          <Pagination
            page={events.data.page}
            pages={events.data.pages}
            onChange={(next) => {
              setPage(next);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="mt-6"
          />
        </>
      ) : hasFilters ? (
        <EmptyState
          icon={Search}
          title="No event clusters match these filters"
          description="Try clearing the keyword or category filter, or lowering the minimum publisher count."
          action={
            <button type="button" onClick={reset} className="btn-secondary">
              Reset filters
            </button>
          }
        />
      ) : (
        <EmptyState
          icon={Layers}
          title="No corroborated events yet"
          description="Events form when at least two different publishers cover the same story within the clustering window. Once a collection sweep has run, clusters will appear here automatically."
        />
      )}
    </div>
  );
}
