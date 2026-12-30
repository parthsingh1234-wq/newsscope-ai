import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorState({ error, onRetry, title = 'Something went wrong' }) {
  const message =
    typeof error === 'string'
      ? error
      : error?.message || 'An unexpected error occurred while loading this section.';
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-12 text-center" role="alert">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-display text-[22px] font-semibold leading-snug tracking-[-0.015em] text-ink dark:text-white">
        {title}
      </h3>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-muted dark:text-slate-400">{message}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="btn-secondary mt-5">
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      ) : null}
    </div>
  );
}
