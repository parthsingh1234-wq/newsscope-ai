import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, BookmarkCheck, ExternalLink, Sparkles, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime, formatModelName } from '../utils/format.js';
import PublisherAvatar from './PublisherAvatar.jsx';
import BriefSections from './BriefSections.jsx';
import { Spinner } from './Loading.jsx';
import ErrorState from './ErrorState.jsx';

export default function ArticleBriefModal({ article, onClose }) {
  const { isBookmarked, toggleBookmark } = useAuth();
  const [brief, setBrief] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!article) {
      setBrief(null);
      setError(null);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setBrief(null);
    api
      .getArticleSummary(article.id)
      .then((data) => {
        if (active) setBrief(data);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [article]);

  useEffect(() => {
    if (!article) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [article, onClose]);

  const saved = article ? isBookmarked(article.id) : false;
  const fromPublisherFeed = brief?.content_status === 'feed_content';

  // Render at the document root so the dialog (z-50) sits above the sticky site
  // header (z-40) even when opened from a page inside the z-10 <main> layer.
  return createPortal(
    <AnimatePresence>
      {article ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose?.();
          }}
          role="dialog"
          aria-modal="true"
          aria-label="AI article brief"
        >
          <motion.div
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-white/60 border-t-white/90 bg-white/90 shadow-overlay backdrop-blur-2xl dark:border-white/10 dark:border-t-white/20 dark:bg-slate-900/95 sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-rule px-5 py-4 dark:border-white/10 sm:px-7">
              <div className="flex min-w-0 items-center gap-2.5">
                <PublisherAvatar name={article.source?.name} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink dark:text-slate-100">{article.source?.name}</p>
                  <p className="font-mono text-[11px] text-ink-muted dark:text-slate-400">{formatDateTime(article.published_at)}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-white/70 hover:text-bbc-red dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Close brief"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
              <h2 className="text-balance font-display text-[24px] font-bold leading-[1.16] tracking-[-0.02em] text-ink dark:text-white sm:text-[30px]">
                {article.title}
              </h2>

              {loading ? (
                <div className="mt-6 flex items-center gap-2 text-sm text-ink-muted dark:text-slate-400" role="status">
                  <Spinner className="h-4 w-4 text-bbc-red" /> Generating brief from the headline, publisher summary and article text when available…
                </div>
              ) : null}

              {error ? (
                <div className="mt-5">
                  <ErrorState error={error} title="Could not generate a brief" />
                </div>
              ) : null}

              {brief ? (
                <div className="mt-5 space-y-6">
                  <div className="rounded-2xl border border-white/60 border-l-4 border-l-bbc-red bg-white/65 p-4 shadow-sm backdrop-blur-md dark:border-white/10 dark:border-l-bbc-red dark:bg-white/5 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center gap-2 font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-red dark:text-red-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      AI brief
                      <span className="chip border border-rule bg-white/70 px-2.5 font-mono text-[10px] font-medium normal-case tracking-normal text-ink-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                        {formatModelName(brief.generated_by)}
                      </span>
                      {brief.has_extracted_content ? (
                        <span className="chip bg-emerald-50 text-[10px] font-semibold normal-case tracking-normal text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                          {fromPublisherFeed ? 'Feed article text' : 'Extracted text'} · {brief.content_word_count} words
                        </span>
                      ) : brief.content_basis ? (
                        <span className="chip bg-white/70 text-[10px] font-semibold normal-case tracking-normal text-ink-muted dark:bg-white/5 dark:text-slate-300">
                          {brief.content_basis === 'publisher_summary' ? 'Publisher summary only' : 'Headline only'}
                        </span>
                      ) : null}
                    </div>
                    <BriefSections text={brief.summary} size="base" />
                  </div>

                  {brief.content_excerpt ? (
                    <div>
                      <p className="section-title mb-2">
                        {fromPublisherFeed ? 'Publisher feed text preview' : 'Publicly extracted text preview'}
                      </p>
                      <div className="rounded-2xl border border-rule bg-white/55 p-4 dark:border-white/10 dark:bg-white/5 sm:p-5">
                        <p className="whitespace-pre-line text-[15.5px] leading-[1.7] text-ink-600 dark:text-slate-300">
                          {brief.content_excerpt}
                        </p>
                        <p className="mt-2.5 border-t border-rule pt-2.5 text-[11px] leading-relaxed text-ink-muted dark:border-white/10 dark:text-slate-400">
                          {fromPublisherFeed ? (
                            <>
                              Attributed to {brief.publisher || article.source?.name}. Supplied by the publisher in its own RSS
                              feed (content:encoded); the feed body may be truncated — read the full report at the source.
                            </>
                          ) : (
                            <>
                              Attributed to {brief.publisher || article.source?.name}. Extracted politely from the publisher&apos;s
                              public article page (robots.txt respected) — read the full report at the source.
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {brief.entities?.length ? (
                    <div>
                      <p className="section-title mb-2">Entities detected</p>
                      <div className="flex flex-wrap gap-1.5">
                        {brief.entities.map((entity) => (
                          <span
                            key={entity}
                            className="chip border border-rule bg-white/70 px-2.5 py-0.5 text-[12px] font-medium normal-case text-ink-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                          >
                            {entity}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {article.summary ? (
                    <div>
                      <p className="section-title mb-2">Publisher summary</p>
                      <p className="text-[15px] leading-[1.65] text-ink-600 dark:text-slate-300">{article.summary}</p>
                    </div>
                  ) : null}

                  <p className="border-t border-rule pt-3 text-xs leading-relaxed text-ink-muted dark:border-white/10 dark:text-slate-400">
                    {brief.caveats}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-rule bg-white/55 px-5 py-3.5 dark:border-white/10 dark:bg-white/5 sm:px-7">
              <a href={article.url} target="_blank" rel="noopener noreferrer" className="btn-primary">
                <ExternalLink className="h-4 w-4" />
                Read full article at {article.source?.name}
              </a>
              <button type="button" onClick={() => toggleBookmark(article.id)} className="btn-secondary">
                {saved ? <BookmarkCheck className="h-4 w-4 text-bbc-red dark:text-red-300" /> : <Bookmark className="h-4 w-4" />}
                {saved ? 'Saved' : 'Save'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
