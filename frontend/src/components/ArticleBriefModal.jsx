import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, BookmarkCheck, ExternalLink, Sparkles, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';
import PublisherAvatar from './PublisherAvatar.jsx';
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

  return (
    <AnimatePresence>
      {article ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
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
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl dark:border-ink-700 dark:bg-ink-900 sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-ink-700">
              <div className="flex min-w-0 items-center gap-2.5">
                <PublisherAvatar name={article.source?.name} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{article.source?.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDateTime(article.published_at)}</p>
                </div>
              </div>
              <button type="button" onClick={onClose} className="btn-ghost -mr-2 -mt-1 px-2 py-1.5" aria-label="Close brief">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-5 sm:px-6">
              <h2 className="text-lg font-semibold leading-snug text-slate-900 dark:text-white sm:text-xl">{article.title}</h2>

              {loading ? (
                <div className="mt-6 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400" role="status">
                  <Spinner className="h-4 w-4 text-accent-500" /> Generating brief from the headline, publisher summary and article text when available…
                </div>
              ) : null}

              {error ? (
                <div className="mt-5">
                  <ErrorState error={error} title="Could not generate a brief" />
                </div>
              ) : null}

              {brief ? (
                <div className="mt-5 space-y-5">
                  <div className="rounded-xl border border-accent-500/25 bg-accent-500/[0.06] p-4">
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-700 dark:text-accent-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      AI brief
                      <span className="chip bg-white/70 font-mono text-[10px] normal-case tracking-normal text-slate-500 dark:bg-ink-800 dark:text-slate-400">
                        {brief.generated_by}
                      </span>
                      {brief.has_extracted_content ? (
                        <span className="chip bg-emerald-500/10 text-[10px] normal-case tracking-normal text-emerald-700 dark:text-emerald-300">
                          {fromPublisherFeed ? 'Feed article text' : 'Extracted text'} · {brief.content_word_count} words
                        </span>
                      ) : brief.content_basis ? (
                        <span className="chip bg-slate-500/10 text-[10px] normal-case tracking-normal text-slate-600 dark:text-slate-300">
                          {brief.content_basis === 'publisher_summary' ? 'Publisher summary only' : 'Headline only'}
                        </span>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">{brief.summary}</p>
                  </div>

                  {brief.content_excerpt ? (
                    <div>
                      <p className="section-title mb-2">
                        {fromPublisherFeed ? 'Publisher feed text preview' : 'Publicly extracted text preview'}
                      </p>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-ink-700 dark:bg-ink-850/60">
                        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                          {brief.content_excerpt}
                        </p>
                        <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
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
                          <span key={entity} className="chip bg-slate-100 text-slate-700 dark:bg-ink-800 dark:text-slate-200">
                            {entity}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {article.summary ? (
                    <div>
                      <p className="section-title mb-2">Publisher summary</p>
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{article.summary}</p>
                    </div>
                  ) : null}

                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{brief.caveats}</p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-ink-700 dark:bg-ink-850/60 sm:px-6">
              <a href={article.url} target="_blank" rel="noopener noreferrer" className="btn-primary">
                <ExternalLink className="h-4 w-4" />
                Read full article at {article.source?.name}
              </a>
              <button type="button" onClick={() => toggleBookmark(article.id)} className="btn-secondary">
                {saved ? <BookmarkCheck className="h-4 w-4 text-accent-600 dark:text-accent-400" /> : <Bookmark className="h-4 w-4" />}
                {saved ? 'Saved' : 'Save'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
