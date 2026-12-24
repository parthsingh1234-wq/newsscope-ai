import { Loader2 } from 'lucide-react';

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-slate-500 dark:text-slate-400" role="status">
      <Spinner className="h-7 w-7 text-accent-500" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function LoadingCards({ count = 4 }) {
  return (
    <div className="grid gap-4" aria-label="Loading content" role="status">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card animate-pulse p-5">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-full bg-slate-200 dark:bg-ink-700" />
            <div className="h-3 w-28 rounded bg-slate-200 dark:bg-ink-700" />
            <div className="ml-auto h-5 w-20 rounded-full bg-slate-200 dark:bg-ink-700" />
          </div>
          <div className="mt-4 h-5 w-4/5 rounded bg-slate-200 dark:bg-ink-700" />
          <div className="mt-2 h-5 w-3/5 rounded bg-slate-200 dark:bg-ink-700" />
          <div className="mt-4 h-3 w-full rounded bg-slate-200 dark:bg-ink-700" />
          <div className="mt-2 h-3 w-11/12 rounded bg-slate-200 dark:bg-ink-700" />
        </div>
      ))}
    </div>
  );
}

export function LoadingBlock({ lines = 3, className = '' }) {
  return (
    <div className={`animate-pulse space-y-3 ${className}`} role="status" aria-label="Loading">
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className="h-3 rounded bg-slate-200 dark:bg-ink-700"
          style={{ width: `${90 - index * 12}%` }}
        />
      ))}
    </div>
  );
}
