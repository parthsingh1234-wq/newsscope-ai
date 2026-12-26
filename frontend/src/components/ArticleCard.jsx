import { useState } from 'react';
import { Bookmark, BookmarkCheck, Copy, ExternalLink, FileText, Sparkles } from 'lucide-react';
import { CategoryBadge } from './Badges.jsx';
import PublisherAvatar from './PublisherAvatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, formatRelativeTime, formatPercent, extractDomain } from '../utils/format.js';

// NOTE: keep this component free of layout assumptions — it is reused on Overview, feeds, search, and bookmarks.

function ScoreBar({ label, value }) {
  if (value === undefined || value === null) return null;
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) * 100)));
  return (
    <div className="min-w-[74px] flex-1">
      <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700">
        <div className="h-full rounded-full bg-accent-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function ArticleCard({
  article,
  showScores = false,
  onOpenBrief,
  compact = false,
  highlightTerms = [],
}) {
  const { isBookmarked, toggleBookmark } = useAuth();
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  if (!article) return null;
  const saved = isBookmarked(article.id);
  const publisher = article.source?.name || 'Unknown publisher';
  const published = article.published_at;
  const hasScores = showScores && article.relevance_score !== undefined;
  const fromPublisherFeed = article.content_status === 'feed_content';

  const handleBookmark = async () => {
    setBusy(true);
    try {
      await toggleBookmark(article.id);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(article.url);
      push('Link copied to clipboard.', 'success');
    } catch {
      push('Could not copy link from this browser.', 'error');
    }
  };

  return (
    <article className={`card group flex flex-col gap-3 transition-colors hover:border-accent-300 dark:hover:border-accent-500/50 ${compact ? 'p-4' : 'p-5'}`}>
      <div className="flex items-center gap-2.5">
        <PublisherAvatar name={publisher} size={compact ? 'sm' : 'md'} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{publisher}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            <time dateTime={published} title={formatDateTime(published)}>
              {formatRelativeTime(published)}
            </time>
            {article.author ? <span> · {article.author}</span> : null}
          </p>
        </div>
        <CategoryBadge category={article.category} />
      </div>

      <div>
        <h3 className={`font-semibold leading-snug text-slate-900 dark:text-white ${compact ? 'text-[15px]' : 'text-lg'}`}>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-accent-600 dark:hover:text-accent-400"
          >
            {article.title}
          </a>
        </h3>
        {article.summary ? (
          <p className={`mt-2 leading-relaxed text-slate-600 dark:text-slate-300 ${compact ? 'line-clamp-2 text-[13px]' : 'line-clamp-3 text-sm'}`}>
            {article.summary}
          </p>
        ) : null}
        {article.has_extracted_content && article.content_excerpt ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-ink-700 dark:bg-ink-850/60">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{fromPublisherFeed ? "From publisher's RSS feed" : 'From the article page'}</span>
              <span className="font-normal normal-case tracking-normal">
                · {article.content_word_count} words {fromPublisherFeed ? 'in feed body' : 'extracted'}
              </span>
            </p>
            <p className={`mt-1 leading-relaxed text-slate-600 dark:text-slate-300 ${compact ? 'line-clamp-2 text-xs' : 'line-clamp-3 text-[13px]'}`}>
              {article.content_excerpt}
            </p>
          </div>
        ) : null}
      </div>

      {article.is_duplicate ? (
        <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
          Near-duplicate of an earlier report — kept as a separate publisher record and linked to the same event.
        </p>
      ) : null}

      {hasScores ? (
        <div className="rounded-lg bg-slate-50 p-3 dark:bg-ink-850/70">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="chip bg-accent-500/10 text-accent-700 dark:text-accent-300">
              <Sparkles className="h-3 w-3" /> Relevance {formatPercent(article.relevance_score)}
            </span>
            {article.matched_terms?.length ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Matched: <span className="font-medium text-slate-700 dark:text-slate-200">{article.matched_terms.join(', ')}</span>
              </span>
            ) : null}
          </div>
          <div className="flex gap-4">
            <ScoreBar label="Keyword" value={article.keyword_score} />
            <ScoreBar label="Semantic" value={article.semantic_score} />
            <ScoreBar label="Combined" value={article.relevance_score} />
          </div>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <a href={article.url} target="_blank" rel="noopener noreferrer" className="btn-secondary px-2.5 py-1.5 text-xs">
          <ExternalLink className="h-3.5 w-3.5" />
          Read at {extractDomain(article.url) || publisher}
        </a>
        <button
          type="button"
          onClick={() => onOpenBrief?.(article)}
          className="btn-ghost px-2.5 py-1.5 text-xs"
          title={
            article.has_extracted_content
              ? fromPublisherFeed
                ? "Generate an AI brief from the headline and publisher-provided RSS article text"
                : 'Generate an AI brief from the headline and publicly extracted article text'
              : "Generate an AI brief from this article's headline and publisher summary"
          }
        >
          <Sparkles className="h-3.5 w-3.5" />
          AI brief
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={copyLink}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-ink-800 dark:hover:text-slate-200"
            aria-label="Copy article link"
            title="Copy link"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBookmark}
            className={`rounded-lg p-2 transition-colors disabled:opacity-50 ${
              saved
                ? 'text-accent-600 hover:bg-accent-50 dark:text-accent-400 dark:hover:bg-ink-800'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-ink-800 dark:hover:text-slate-200'
            }`}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark article'}
            aria-pressed={saved}
            title={saved ? 'Remove bookmark' : 'Save for later'}
          >
            {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </article>
  );
}

export function ArticleCardSkeleton() {
  return (
    <div className="card animate-pulse p-5" role="status" aria-label="Loading article">
      <div className="flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-ink-700" />
        <div className="space-y-1.5">
          <div className="h-3 w-28 rounded bg-slate-200 dark:bg-ink-700" />
          <div className="h-2.5 w-20 rounded bg-slate-200 dark:bg-ink-700" />
        </div>
        <div className="ml-auto h-5 w-24 rounded-full bg-slate-200 dark:bg-ink-700" />
      </div>
      <div className="mt-4 h-5 w-11/12 rounded bg-slate-200 dark:bg-ink-700" />
      <div className="mt-2 h-5 w-3/5 rounded bg-slate-200 dark:bg-ink-700" />
      <div className="mt-4 h-3 w-full rounded bg-slate-200 dark:bg-ink-700" />
      <div className="mt-2 h-3 w-10/12 rounded bg-slate-200 dark:bg-ink-700" />
      <div className="mt-5 flex gap-2">
        <div className="h-8 w-36 rounded-lg bg-slate-200 dark:bg-ink-700" />
        <div className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-ink-700" />
      </div>
    </div>
  );
}
