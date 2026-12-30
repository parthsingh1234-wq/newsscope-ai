import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Info, MapPin, Newspaper, Search, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import PageHeader from '../components/PageHeader.jsx';
import ArticleCard, { ArticleCardSkeleton } from '../components/ArticleCard.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import Pagination from '../components/Pagination.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { formatNumber } from '../utils/format.js';
import { CATEGORY_OPTIONS } from '../utils/constants.js';

export default function NewsFeedPage({ region, eyebrow, title, description, icon: Icon = Newspaper }) {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [sort, setSort] = useState('latest');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [briefArticle, setBriefArticle] = useState(null);

  const sources = useApi(() => api.getSources({ region }), [region]);
  const articles = useApi(
    () =>
      api.listArticles({
        page,
        page_size: 12,
        region,
        category: category || undefined,
        source_id: sourceId || undefined,
        sort,
        q: appliedKeyword || undefined,
      }),
    [region, page, category, sourceId, sort, appliedKeyword],
  );

  useEffect(() => {
    setPage(1);
    setCategory('');
    setSourceId('');
    setSort('latest');
    setKeyword('');
    setAppliedKeyword('');
  }, [region]);

  const regionSources = sources.data || [];
  const availableSources = useMemo(() => regionSources.filter((s) => s.enabled), [regionSources]);
  const unavailableSources = useMemo(() => regionSources.filter((s) => !s.enabled), [regionSources]);

  const updateFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const applyKeyword = (event) => {
    event.preventDefault();
    setAppliedKeyword(keyword.trim());
    setPage(1);
  };

  const clearFilters = () => {
    setCategory('');
    setSourceId('');
    setKeyword('');
    setAppliedKeyword('');
    setSort('latest');
    setPage(1);
  };

  const hasFilters = Boolean(category || sourceId || appliedKeyword || sort !== 'latest');
  const total = articles.data?.total ?? 0;

  return (
    <div>
      <PageHeader eyebrow={eyebrow} icon={Icon} title={title} description={description}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {sources.loading && !sources.data ? (
            <span className="text-slate-500">Checking publisher feeds…</span>
          ) : (
            <>
              <span className="chip border border-rule bg-white/55 text-ink-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {availableSources.length} live feed{availableSources.length === 1 ? '' : 's'}
              </span>
              {unavailableSources.length ? (
                <span className="chip border border-amber-600/30 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300" title="No public RSS feed is available for these publishers">
                  {unavailableSources.length} unavailable: {unavailableSources.map((s) => s.name).join(', ')}
                </span>
              ) : null}
              {articles.data ? (
                <span className="chip border border-rule bg-white/55 text-ink-600 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">
                  {formatNumber(total)} article{total === 1 ? '' : 's'} in this view
                </span>
              ) : null}
            </>
          )}
        </div>
      </PageHeader>

      {unavailableSources.length ? (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber-600/25 border-l-4 border-l-amber-600 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/25 dark:border-l-amber-500 dark:bg-amber-500/[0.07] dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong className="font-semibold">{unavailableSources.map((s) => s.name).join(', ')}</strong>{' '}
            {unavailableSources.length === 1 ? 'is' : 'are'} listed for transparency but not collected automatically: no public RSS feed
            is available, and the publisher&apos;s terms require an authorized API. The platform does not scrape or fabricate their
            coverage. See <Link to="/settings" className="underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-100">Settings → Sources</Link> for details.
          </p>
        </div>
      ) : null}

      {/* Filter bar */}
      <div className="card mb-6 space-y-4 border-t border-rule p-4 dark:border-t-bbc-red">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form onSubmit={applyKeyword} className="relative flex-1" role="search">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={`Filter ${region === 'india' ? 'Indian' : 'global'} headlines by keyword…`}
              className="input pl-9 pr-24"
              aria-label="Filter headlines by keyword"
            />
            <button type="submit" className="btn-secondary absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs">
              Apply
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sourceId}
              onChange={(event) => updateFilter(setSourceId)(event.target.value)}
              className="input w-auto min-w-[150px]"
              aria-label="Filter by publisher"
            >
              <option value="">All publishers</option>
              {availableSources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => updateFilter(setSort)(sort === 'latest' ? 'oldest' : 'latest')}
              className="btn-secondary"
              title="Toggle sort order"
            >
              {sort === 'latest' ? <ArrowDownWideNarrow className="h-4 w-4" /> : <ArrowUpNarrowWide className="h-4 w-4" />}
              {sort === 'latest' ? 'Newest first' : 'Oldest first'}
            </button>
            {hasFilters ? (
              <button type="button" onClick={clearFilters} className="btn-ghost">
                <X className="h-4 w-4" /> Clear
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => updateFilter(setCategory)('')}
            aria-pressed={!category}
            className={`chip shrink-0 border px-3 py-1.5 transition-colors ${
              !category
                ? 'border-bbc-red bg-bbc-red text-white'
                : 'border-rule bg-white/70 text-ink-600 hover:border-bbc-red hover:text-bbc-red dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:border-red-400 dark:hover:text-white'
            }`}
          >
            All categories
          </button>
          {CATEGORY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => updateFilter(setCategory)(category === option ? '' : option)}
              aria-pressed={category === option}
              className={`chip shrink-0 border px-3 py-1.5 transition-colors ${
                category === option
                  ? 'border-bbc-red bg-bbc-red text-white'
                  : 'border-rule bg-white/70 text-ink-600 hover:border-bbc-red hover:text-bbc-red dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:border-red-400 dark:hover:text-white'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Feed */}
      {articles.error ? (
        <ErrorState error={articles.error} onRetry={articles.refetch} title="Could not load articles" />
      ) : articles.loading && !articles.data ? (
        <div className="grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ArticleCardSkeleton key={index} />
          ))}
        </div>
      ) : articles.data?.items?.length ? (
        <>
          <div className={`grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3 ${articles.loading ? 'opacity-60 transition-opacity' : ''}`}>
            {articles.data.items.map((article) => (
              <ArticleCard key={article.id} article={article} onOpenBrief={setBriefArticle} />
            ))}
          </div>
          <Pagination
            page={articles.data.page}
            pages={articles.data.pages}
            onChange={(nextPage) => {
              setPage(nextPage);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="mt-6"
          />
        </>
      ) : hasFilters ? (
        <EmptyState
          icon={Search}
          title="No headlines match these filters"
          description="Try a different category, publisher or keyword, or clear the filters to see everything collected."
          action={
            <button type="button" onClick={clearFilters} className="btn-secondary">
              Clear filters
            </button>
          }
        />
      ) : (
        <EmptyState
          icon={MapPin}
          title={`No ${region === 'india' ? 'Indian' : 'global'} headlines collected yet`}
          description="The scheduled collection job runs every 30 minutes. You can also trigger a sweep manually from Settings → Admin tools (requires the admin key)."
          action={
            <Link to="/settings" className="btn-primary">
              Open Settings
            </Link>
          }
        />
      )}

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </div>
  );
}
