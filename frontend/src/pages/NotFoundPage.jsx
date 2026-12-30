import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Radio } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="card mx-auto max-w-xl border-t-2 border-t-bbc-red p-8 text-center sm:p-10">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-bbc-red-tint text-bbc-red dark:bg-red-500/10 dark:text-red-300">
        <Radio className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="mt-4 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-bbc-red dark:text-red-300">404 · Off the radar</p>
      <h1 className="mt-2 text-[30px] font-bold leading-[1.12] tracking-[-0.01em] text-ink-900 dark:text-white">
        This page is off the radar
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-500 dark:text-slate-300">
        The address may be mistyped, or the page has moved. Head back to the overview or search the collected coverage instead.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link to="/" className="btn-primary">
          <ArrowLeft className="h-4 w-4" /> Back to overview
        </Link>
        <Link to="/explore" className="btn-secondary">
          <Compass className="h-4 w-4" /> Explore news
        </Link>
      </div>
    </div>
  );
}
