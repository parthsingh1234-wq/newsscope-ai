import { categoryStyle } from '../utils/format.js';

export function CategoryBadge({ category, className = '' }) {
  if (!category) return null;
  return (
    <span className={`chip whitespace-nowrap ${categoryStyle(category)} ${className}`}>{category}</span>
  );
}

const STATUS_STYLES = {
  active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/25',
  error: 'bg-red-500/10 text-red-700 dark:text-red-300 ring-1 ring-inset ring-red-500/25',
  unavailable: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-500/25',
  unknown: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 ring-1 ring-inset ring-slate-500/25',
  pending: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 ring-1 ring-inset ring-slate-500/25',
};

const STATUS_DOTS = {
  active: 'bg-emerald-500',
  error: 'bg-red-500',
  unavailable: 'bg-amber-500',
  unknown: 'bg-slate-400',
  pending: 'bg-slate-400',
};

export function StatusBadge({ status = 'unknown', label }) {
  const key = String(status).toLowerCase();
  return (
    <span className={`chip capitalize ${STATUS_STYLES[key] || STATUS_STYLES.unknown}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOTS[key] || STATUS_DOTS.unknown}`} />
      {label || key}
    </span>
  );
}

export function ScoreBadge({ label, value, tone = 'blue' }) {
  if (value === undefined || value === null) return null;
  const tones = {
    blue: 'bg-accent-500/10 text-accent-700 dark:text-accent-300',
    emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    slate: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
  };
  return (
    <span className={`chip tabular-nums ${tones[tone] || tones.blue}`}>
      {label} {Math.round(Number(value) * 100)}%
    </span>
  );
}
