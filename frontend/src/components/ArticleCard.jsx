import { useState } from 'react';
import { Bookmark, BookmarkCheck, Copy, ExternalLink, FileText, Sparkles } from 'lucide-react';
import { CategoryBadge } from './Badges.jsx';
import PublisherAvatar from './PublisherAvatar.jsx';
import StoryImage from './StoryImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime, formatRelativeTime, formatPercent, extractDomain } from '../utils/format.js';

// NOTE: keep this component free of layout assumptions — it is reused on Overview, feeds, search, and bookmarks.

function ScoreBar({ label, value }) {
  if (value === undefined || value === null) return null;
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) * 100)));
  return (
    <div className="min-w-[74px] flex-1">
      <div className="flex items-center justify-between font-display text-[10px] font-bold uppercase tracking-[0.06em] text-ink-muted dark:text-slate-400">
        <span>{label}</span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
        <div className="h-full rounded-full bg-bbc-red" style={{ width: `${pct}%` }} />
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
    <article
      className={`group flex h-full min-w-0 flex-col ${
        compact
          ? 'gap-2.5 border-t border-rule pt-4 dark:border-white/10'
          : 'card-solid gap-3 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-glass dark:hover:border-white/20 dark:hover:shadow-glass-dark'
      }`}
    >
      {!compact && article.thumbnail_url ? (
        <div className="overflow-hidden rounded-xl">
          <StoryImage
            src={article.thumbnail_url}
            category={article.category}
            className="aspect-video w-full transition-transform duration-300 group-hover:scale-[1.02]"
            decorative
          />
        </div>
      ) : null}

      <div className="flex items-center gap-2.5">
        <PublisherAvatar name={publisher} size={compact ? 'sm' : 'md'} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight text-ink dark:text-slate-100">{publisher}</p>
          <p className="mt-0.5 truncate font-mono text-[11px] leading-tight text-ink-muted dark:text-slate-400">
            <time dateTime={published} title={formatDateTime(published)}>
              {formatRelativeTime(published)}
            </time>
            {article.author ? <span> · {article.author}</span> : null}
          </p>
        </div>
        <CategoryBadge category={article.category} className="shrink-0" />
      </div>

      <div>
        <h3
          className={`text-balance font-display font-semibold tracking-[-0.015em] text-ink dark:text-white ${
            compact ? 'text-[18px] leading-[1.28]' : 'text-[20px] leading-[1.28]'
          }`}
        >
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-bbc-red dark:hover:text-red-300"
          >
            {article.title}
          </a>
        </h3>
        {article.summary ? (
          <p
            className={`mt-2 text-pretty leading-[1.55] text-ink-muted dark:text-slate-300 ${
              compact ? 'line-clamp-3 text-[13.5px]' : 'line-clamp-5 text-[14px]'
            }`}
          >
            {article.summary}
          </p>
        ) : null}
        {article.has_extracted_content && article.content_excerpt ? (
          <div className="mt-3 rounded-xl border border-rule bg-white/55 px-3 py-2.5 dark:border-white/10 dark:bg-white/5">
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-display text-[10px] font-bold uppercase tracking-[0.08em] text-ink-muted dark:text-slate-400">
              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{fromPublisherFeed ? "From publisher's RSS feed" : 'From the article page'}</span>
              <span className="font-mono font-medium normal-case tracking-normal">
                · {article.content_word_count} words {fromPublisherFeed ? 'in feed body' : 'extracted'}
              </span>
            </p>
            <p
              className={`mt-1.5 leading-relaxed text-ink-600 dark:text-slate-300 ${
                compact ? 'line-clamp-4 text-xs' : 'line-clamp-6 text-[13px]'
              }`}
            >
              {article.content_excerpt}
            </p>
          </div>
        ) : null}
      </div>

      {article.is_duplicate ? (
        <p className="border-l-2 border-amber-500 pl-2.5 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
          Near-duplicate of an earlier report — kept as a separate publisher record and linked to the same event.
        </p>
      ) : null}

      {hasScores ? (
        <div className="rounded-xl border border-rule bg-white/55 p-3 dark:border-white/10 dark:bg-white/5">
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            <span className="chip bg-bbc-red-soft text-bbc-red dark:bg-red-500/15 dark:text-red-300">
              <Sparkles className="h-3 w-3" /> Relevance {formatPercent(article.relevance_score)}
            </span>
            {article.matched_terms?.length ? (
              <span className="text-xs text-ink-muted dark:text-slate-400">
                Matched: <span className="font-medium text-ink dark:text-slate-200">{article.matched_terms.join(', ')}</span>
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

      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1.5">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary min-h-[34px] px-3 py-2 text-xs"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Read at {extractDomain(article.url) || publisher}
        </a>
        <button
          type="button"
          onClick={() => onOpenBrief?.(article)}
          className="btn-ghost min-h-[34px] px-2.5 py-2 text-xs"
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
        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-bbc-red-soft hover:text-bbc-red dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Copy article link"
            title="Copy link"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBookmark}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
              saved
                ? 'bg-bbc-red-soft text-bbc-red hover:bg-bbc-red-soft/80 dark:bg-red-500/15 dark:text-red-300'
                : 'text-ink-muted hover:bg-bbc-red-soft hover:text-bbc-red dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white'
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
    <div
      className="card-solid flex h-full animate-pulse flex-col gap-3 p-5"
      role="status"
      aria-label="Loading article"
    >
      <div className="aspect-video w-full rounded-xl bg-slate-900/10 dark:bg-white/10" />
      <div className="flex items-center gap-2.5">
        <div className="h-7 w-7 rounded-full bg-slate-900/10 dark:bg-white/10" />
        <div className="space-y-1.5">
          <div className="h-3 w-28 rounded-full bg-slate-900/10 dark:bg-white/10" />
          <div className="h-2.5 w-20 rounded-full bg-slate-900/5 dark:bg-white/5" />
        </div>
        <div className="ml-auto h-3 w-16 rounded-full bg-slate-900/5 dark:bg-white/5" />
      </div>
      <div className="h-6 w-11/12 rounded-lg bg-slate-900/10 dark:bg-white/10" />
      <div className="h-6 w-3/5 rounded-lg bg-slate-900/10 dark:bg-white/10" />
      <div className="h-3 w-full rounded-full bg-slate-900/5 dark:bg-white/5" />
      <div className="h-3 w-10/12 rounded-full bg-slate-900/5 dark:bg-white/5" />
      <div className="mt-2 flex gap-2">
        <div className="h-9 w-36 rounded-full bg-slate-900/5 dark:bg-white/5" />
        <div className="h-9 w-24 rounded-full bg-slate-900/5 dark:bg-white/5" />
      </div>
    </div>
  );
}
