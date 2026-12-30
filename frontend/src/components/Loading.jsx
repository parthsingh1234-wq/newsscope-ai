import { Loader2 } from 'lucide-react';

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-ink-muted dark:text-slate-400" role="status">
      <Spinner className="h-7 w-7 text-bbc-red" />
      <p className="font-mono text-[12px] uppercase tracking-[0.08em]">{label}</p>
    </div>
  );
}

export function LoadingCards({ count = 4 }) {
  return (
    <div className="grid gap-5 md:grid-cols-2" aria-label="Loading content" role="status">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-white/50 bg-white/60 p-5 shadow-glass backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/55 dark:shadow-glass-dark"
        >
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-full bg-slate-900/10 dark:bg-white/10" />
            <div className="h-3 w-28 rounded-full bg-slate-900/10 dark:bg-white/10" />
            <div className="ml-auto h-3 w-20 rounded-full bg-slate-900/10 dark:bg-white/10" />
          </div>
          <div className="mt-4 h-6 w-4/5 rounded-lg bg-slate-900/10 dark:bg-white/10" />
          <div className="mt-2 h-6 w-3/5 rounded-lg bg-slate-900/10 dark:bg-white/10" />
          <div className="mt-4 h-3 w-full rounded-full bg-slate-900/5 dark:bg-white/5" />
          <div className="mt-2 h-3 w-11/12 rounded-full bg-slate-900/5 dark:bg-white/5" />
          <div className="mt-4 h-3 w-2/3 rounded-full bg-slate-900/5 dark:bg-white/5" />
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
          className="h-3 rounded-full bg-slate-900/10 dark:bg-white/10"
          style={{ width: `${90 - index * 12}%` }}
        />
      ))}
    </div>
  );
}
