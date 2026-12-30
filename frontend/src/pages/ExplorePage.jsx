import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Filter,
  Gauge,
  Globe2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import PageHeader from '../components/PageHeader.jsx';
import SearchBar, { EXAMPLE_QUERIES } from '../components/SearchBar.jsx';
import ArticleCard from '../components/ArticleCard.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import Pagination from '../components/Pagination.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { Spinner } from '../components/Loading.jsx';
import { formatNumber, formatPercent } from '../utils/format.js';
import { CATEGORY_OPTIONS } from '../utils/constants.js';

const MODE_HELP = {
  hybrid: 'Blends semantic similarity (60%) with keyword relevance (40%).',
  semantic: 'Ranks by embedding similarity — finds related stories even without shared keywords.',
  keyword: 'Classic title/summary keyword matching.',
};

function SelectField({ label, value, onChange, children }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="input">
        {children}
      </select>
    </label>
  );
}

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const urlPage = Math.max(1, Number(searchParams.get('page') || 1) || 1);

  const [mode, setMode] = useState('hybrid');
  const [threshold, setThreshold] = useState(0.08);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [liveRefreshNonce, setLiveRefreshNonce] = useState(0);
  const [filters, setFilters] = useState({
    publisher: '',
    category: '',
    region: '',
    date_from: '',
    date_to: '',
    include_duplicates: true,
    with_content: false,
  });
  const [briefArticle, setBriefArticle] = useState(null);

  const sources = useApi(() => api.getSources(), []);

  // Only run when a query exists in the URL.
  const searchState = useApi(
    () =>
      api.search({
        q: urlQuery,
        page: urlPage,
        page_size: 12,
        mode,
        threshold,
        publisher: filters.publisher || undefined,
        category: filters.category || undefined,
        region: filters.region || undefined,
        date_from: filters.date_from ? new Date(filters.date_from).toISOString() : undefined,
        date_to: filters.date_to ? new Date(`${filters.date_to}T23:59:59`).toISOString() : undefined,
        include_duplicates: filters.include_duplicates,
        with_content: filters.with_content || undefined,
        live: true,
        force_live: liveRefreshNonce > 0 ? true : undefined,
      }),
    [
      urlQuery,
      urlPage,
      mode,
      threshold,
      filters.publisher,
      filters.category,
      filters.region,
      filters.date_from,
      filters.date_to,
      filters.include_duplicates,
      filters.with_content,
      liveRefreshNonce,
    ],
    { immediate: Boolean(urlQuery) },
  );

  // Reset to page 1 when filters/mode change (but keep the query).
  useEffect(() => {
    if (urlPage > 1) {
      const next = new URLSearchParams(searchParams);
      next.delete('page');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, threshold, filters.publisher, filters.category, filters.region, filters.date_from, filters.date_to, filters.include_duplicates, filters.with_content]);

  const runSearch = (query) => {
    setLiveRefreshNonce(0);
    const next = new URLSearchParams();
    next.set('q', query);
    setSearchParams(next);
  };

  const goToPage = (page) => {
    const next = new URLSearchParams(searchParams);
    if (page <= 1) next.delete('page');
    else next.set('page', String(page));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetFilters = () => {
    setFilters({
      publisher: '',
      category: '',
      region: '',
      date_from: '',
      date_to: '',
      include_duplicates: true,
      with_content: false,
    });
  };

  const activeFilterCount = useMemo(
    () =>
      [
        filters.publisher,
        filters.category,
        filters.region,
        filters.date_from,
        filters.date_to,
        filters.include_duplicates === false ? 'no-dup' : '',
        filters.with_content ? 'with-content' : '',
      ].filter(Boolean).length,
    [filters],
  );

  const data = searchState.data;
  const publisherOptions = sources.data || [];
  const grouped = useMemo(() => {
    const globalSources = publisherOptions.filter((s) => s.region === 'global');
    const indianSources = publisherOptions.filter((s) => s.region === 'india');
    return { globalSources, indianSources };
  }, [publisherOptions]);

  return (
    <div>
      <PageHeader
        eyebrow="Explore News"
        icon={Compass}
        title="Search the news in plain language"
        description="Hybrid search combines semantic similarity with keyword matching across every collected headline, then lets you narrow by publisher, category, region and date."
      >
        <SearchBar initialValue={urlQuery} onSubmit={runSearch} size="lg" showExamples={!urlQuery} autoFocus={!urlQuery} />
      </PageHeader>

      {urlQuery ? (
        <div className="space-y-5">
          {/* Controls */}
          <div className="card p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[180px] flex-1">
                <span className="label">Search mode</span>
                <div className="inline-flex w-full rounded-full border border-rule-strong bg-white/70 p-1 shadow-sm dark:border-white/15 dark:bg-white/5 sm:w-auto" role="group" aria-label="Search mode">
                  {[
                    { key: 'hybrid', label: 'Hybrid', icon: Sparkles },
                    { key: 'semantic', label: 'Semantic', icon: Gauge },
                    { key: 'keyword', label: 'Keyword', icon: Search },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setMode(item.key)}
                        aria-pressed={mode === item.key}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors sm:flex-none ${
                          mode === item.key
                            ? 'bg-bbc-red text-white shadow-sm'
                            : 'text-ink-500 hover:text-bbc-red dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" /> {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block w-full sm:w-44">
                <span className="label">
                  Min. relevance: <span className="font-bold text-slate-700 dark:text-slate-200">{Math.round(threshold * 100)}%</span>
                </span>
                <input
                  type="range"
                  min="0"
                  max="0.6"
                  step="0.01"
                  value={threshold}
                  onChange={(event) => setThreshold(Number(event.target.value))}
                  className="mt-2.5 w-full accent-accent-600"
                  aria-label="Minimum relevance threshold"
                />
              </label>

              <button
                type="button"
                onClick={() => setLiveRefreshNonce((n) => n + 1)}
                disabled={searchState.loading}
                className="btn-secondary ml-auto"
                title="Query Bing News and Google News live for fresh global articles matching this search"
              >
                <Globe2 className="h-4 w-4 text-accent-600 dark:text-accent-400" />
                {searchState.loading ? 'Searching web…' : 'Search live web'}
              </button>

              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="btn-secondary"
                aria-expanded={showAdvanced}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeFilterCount > 0 ? (
                  <span className="rounded-full bg-accent-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{activeFilterCount}</span>
                ) : null}
                {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{MODE_HELP[mode]}</p>

            {showAdvanced ? (
              <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 dark:border-white/10 sm:grid-cols-2 lg:grid-cols-3">
                <SelectField label="Publisher" value={filters.publisher} onChange={(v) => setFilters((f) => ({ ...f, publisher: v }))}>
                  <option value="">All publishers</option>
                  <optgroup label="Global">
                    {grouped.globalSources.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="India">
                    {grouped.indianSources.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                </SelectField>

                <SelectField label="Category" value={filters.category} onChange={(v) => setFilters((f) => ({ ...f, category: v }))}>
                  <option value="">All categories</option>
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SelectField>

                <SelectField label="Region" value={filters.region} onChange={(v) => setFilters((f) => ({ ...f, region: v }))}>
                  <option value="">Global + India</option>
                  <option value="global">Global publishers</option>
                  <option value="india">Indian publishers</option>
                </SelectField>

                <label className="block">
                  <span className="label">Published from</span>
                  <input
                    type="date"
                    value={filters.date_from}
                    onChange={(event) => setFilters((f) => ({ ...f, date_from: event.target.value }))}
                    className="input"
                  />
                </label>
                <label className="block">
                  <span className="label">Published to</span>
                  <input
                    type="date"
                    value={filters.date_to}
                    onChange={(event) => setFilters((f) => ({ ...f, date_to: event.target.value }))}
                    className="input"
                  />
                </label>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 pb-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={filters.with_content}
                        onChange={(event) => setFilters((f) => ({ ...f, with_content: event.target.checked }))}
                        className="h-4 w-4 rounded border-slate-300 text-accent-600 focus:ring-accent-500 dark:border-white/15 dark:bg-white/5"
                      />
                      Full text only
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={filters.include_duplicates}
                        onChange={(event) => setFilters((f) => ({ ...f, include_duplicates: event.target.checked }))}
                        className="h-4 w-4 rounded border-slate-300 text-accent-600 focus:ring-accent-500 dark:border-white/15 dark:bg-white/5"
                      />
                      Include syndicated copies
                    </label>
                  </div>
                  <button type="button" onClick={resetFilters} className="btn-ghost px-2.5 py-1.5 text-xs" disabled={activeFilterCount === 0}>
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {/* Live global discovery notice */}
          {data?.live_search_used && data?.live_search_note && !searchState.loading ? (
            <div className="flex items-center gap-2 border border-emerald-600/25 border-l-4 border-l-emerald-600 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/25 dark:border-l-emerald-500 dark:bg-emerald-500/[0.07] dark:text-emerald-200">
              <Globe2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong className="font-semibold">Live global discovery:</strong> {data.live_search_note}
              </span>
            </div>
          ) : null}

          {/* Result meta */}
          {data && !searchState.loading ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              <span>
                <strong className="font-semibold text-slate-900 dark:text-white">{formatNumber(data.total)}</strong>{' '}
                {data.total === 1 ? 'result' : 'results'} for{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">“{data.query}”</strong>
              </span>
              <span className="text-slate-400 dark:text-slate-500">·</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {data.mode} mode · {data.took_ms} ms · threshold {formatPercent(data.threshold)}
              </span>
              {data.fallback_used ? (
                <span className="chip bg-amber-500/10 text-amber-700 dark:text-amber-300">
                  Semantic model unavailable — keyword results shown
                </span>
              ) : null}
              {searchState.loading ? <Spinner className="h-4 w-4 text-accent-500" /> : null}
            </div>
          ) : null}

          {searchState.error ? (
            <ErrorState error={searchState.error} onRetry={searchState.refetch} title="Search failed" />
          ) : searchState.loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500 dark:text-slate-400" role="status">
              <Spinner className="h-5 w-5 text-accent-500" /> Searching collected articles…
            </div>
          ) : data && data.results.length ? (
            <>
              <div className={`grid gap-x-6 gap-y-8 md:grid-cols-2 ${searchState.loading ? 'opacity-60 transition-opacity' : ''}`}>
                {data.results.map((result) => (
                  <ArticleCard key={result.id} article={result} showScores onOpenBrief={setBriefArticle} />
                ))}
              </div>
              <Pagination page={data.page} pages={data.pages} onChange={goToPage} className="mt-6" />
            </>
          ) : data ? (
            <EmptyState
              icon={Filter}
              title="No articles matched this search"
              description="Try lowering the relevance threshold, switching to hybrid mode, widening the date range, or removing a filter. Semantic search needs articles to be embedded first — run a collection sweep if the dataset is empty."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setThreshold(0.02);
                    setMode('hybrid');
                    resetFilters();
                  }}
                  className="btn-secondary"
                >
                  <RotateCcw className="h-4 w-4" /> Relax search settings
                </button>
              }
            />
          ) : null}
        </div>
      ) : (
        <div className="card border-t border-rule p-6 dark:border-t-bbc-red sm:p-8">
          <h2 className="flex items-center gap-2 text-[22px] font-semibold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-accent-600 dark:text-accent-400" /> How semantic search works here
          </h2>
          <div className="mt-4 grid gap-5 md:grid-cols-3">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Meaning, not just keywords</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Every collected headline, summary and full article text when available (publicly extracted or publisher-provided in its RSS feed) is converted into a vector embedding. Queries are embedded the same way so
                “border standoff” can find “Himalayan tensions” even without the same words.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Hybrid scoring</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Results blend semantic similarity with keyword boosts for terms in the headline, summary and article text when available. You can compare all
                three scores on every card and switch modes.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Live global web discovery</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Searching a person or topic outside our top-stories feeds — like “Harry Brook” — automatically searches Bing News &amp; Google News worldwide, extracts article text where publishers allow, and indexes direct publisher links immediately (Google News links stay as headline-only records pointing to Google News).
              </p>
            </div>
          </div>
          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-white/10">
            <p className="section-title mb-3">Popular searches</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_QUERIES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => runSearch(example)}
                  className="chip border border-rule bg-white/70 px-3 py-1.5 text-sm font-medium normal-case text-ink-700 transition-colors hover:border-bbc-red hover:text-bbc-red dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:border-red-400 dark:hover:text-red-300"
                >
                  <Search className="h-3.5 w-3.5" /> {example}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </div>
  );
}
