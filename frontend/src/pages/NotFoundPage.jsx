import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Radio } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="card mx-auto max-w-xl p-8 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-500/10 text-accent-700 dark:text-accent-300">
        <Radio className="h-6 w-6" />
      </span>
      <p className="mt-4 text-xs font-bold uppercase tracking-widest text-accent-600 dark:text-accent-400">404</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">This page is off the radar</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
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
