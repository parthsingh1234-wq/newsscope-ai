import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, LogIn, Trash2, UserPlus } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/PageHeader.jsx';
import ArticleCard, { ArticleCardSkeleton } from '../components/ArticleCard.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { formatDateTime } from '../utils/format.js';

export default function BookmarksPage() {
  const { token, user, initializing, openAuthModal, logout, toggleBookmark } = useAuth();
  const [briefArticle, setBriefArticle] = useState(null);
  const bookmarks = useApi(() => api.getBookmarks(), [token], { immediate: Boolean(token) });

  const rows = bookmarks.data || [];

  return (
    <div>
      <PageHeader
        eyebrow="Bookmarks"
        icon={Bookmark}
        title="Your saved reading list"
        description="Articles you save are stored privately against your account. Headlines are snapshots of what the publisher reported when the article was collected — always open the original to read the latest version."
      />

      {!token && !initializing ? (
        <div className="card mx-auto max-w-xl border-t-2 border-t-bbc-red p-6 text-center sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-bbc-red-tint text-bbc-red dark:bg-red-500/10 dark:text-red-300">
            <Bookmark className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-[24px] font-bold leading-snug text-slate-900 dark:text-white">Sign in to see your bookmarks</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-600 dark:text-slate-300">
            Bookmarking needs a free account so your saved articles follow you between devices. Sign in, or create an account in a few
            seconds — only an email and password are required.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => openAuthModal('login')} className="btn-primary">
              <LogIn className="h-4 w-4" /> Sign in
            </button>
            <button type="button" onClick={() => openAuthModal('register')} className="btn-secondary">
              <UserPlus className="h-4 w-4" /> Create account
            </button>
          </div>
          <p className="mt-4 text-xs text-ink-500 dark:text-slate-400">
            Prefer to browse first? <Link to="/explore" className="font-semibold text-accent-700 hover:underline dark:text-accent-300">Explore news</Link>
          </p>
        </div>
      ) : initializing ? (
        <div className="grid gap-x-6 gap-y-8 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <ArticleCardSkeleton key={index} />
          ))}
        </div>
      ) : bookmarks.error ? (
        <ErrorState
          error={bookmarks.error}
          onRetry={bookmarks.refetch}
          title="Could not load bookmarks"
        />
      ) : bookmarks.loading && !bookmarks.data ? (
        <div className="grid gap-x-6 gap-y-8 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <ArticleCardSkeleton key={index} />
          ))}
        </div>
      ) : rows.length ? (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3 text-sm text-slate-600 dark:border-white/10 dark:text-slate-300">
            <p>
              <strong className="font-semibold text-slate-900 dark:text-white">{rows.length}</strong> saved article
              {rows.length === 1 ? '' : 's'} for <span className="font-medium">{user?.email}</span>
            </p>
            <button type="button" onClick={bookmarks.refetch} className="btn-ghost px-2.5 py-1.5 text-xs" disabled={bookmarks.loading}>
              Refresh
            </button>
          </div>
          <div className={`grid gap-x-6 gap-y-8 md:grid-cols-2 ${bookmarks.loading ? 'opacity-60 transition-opacity' : ''}`}>
            {rows.map((row) => (
              <div key={row.id} className="flex flex-col">
                <ArticleCard article={row.article} onOpenBrief={setBriefArticle} />
                <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Saved {formatDateTime(row.created_at)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const result = await toggleBookmark(row.article_id);
                      if (result === false) bookmarks.refetch();
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
                    aria-label={`Remove bookmark for ${row.article.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Signed in as <span className="font-medium text-slate-700 dark:text-slate-300">{user?.email}</span>
            </span>
            <button type="button" onClick={logout} className="btn-ghost px-2.5 py-1.5 text-xs">
              Sign out
            </button>
          </div>
        </>
      ) : (
        <EmptyState
          icon={Bookmark}
          title="No bookmarks yet"
          description="Tap the bookmark icon on any article card to save it here for later. You can bookmark from Explore News, Global News, Indian News, event clusters and search results."
          action={
            <Link to="/explore" className="btn-primary">
              Find news to save <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      )}

      <ArticleBriefModal article={briefArticle} onClose={() => setBriefArticle(null)} />
    </div>
  );
}
