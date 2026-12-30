export function CategoryBadge({ category, className = '' }) {
  if (!category) return null;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full bg-bbc-red-soft px-2.5 py-1 font-display text-[10px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-red dark:bg-red-500/15 dark:text-red-300 ${className}`}
    >
      {category}
    </span>
  );
}

const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/25 dark:bg-emerald-500/10 dark:text-emerald-300',
  error: 'bg-red-50 text-red-800 ring-1 ring-inset ring-red-600/25 dark:bg-red-500/10 dark:text-red-300',
  unavailable: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25 dark:bg-amber-500/10 dark:text-amber-300',
  unknown: 'bg-white/60 text-ink-muted ring-1 ring-inset ring-rule dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
  pending: 'bg-white/60 text-ink-muted ring-1 ring-inset ring-rule dark:bg-white/5 dark:text-slate-300 dark:ring-white/10',
};

const STATUS_DOTS = {
  active: 'bg-emerald-600',
  error: 'bg-red-600',
  unavailable: 'bg-amber-600',
  unknown: 'bg-ink-400',
  pending: 'bg-ink-400',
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

export function ScoreBadge({ label, value, tone = 'red' }) {
  if (value === undefined || value === null) return null;
  const tones = {
    red: 'bg-bbc-red-soft text-bbc-red dark:bg-red-500/15 dark:text-red-300',
    blue: 'bg-bbc-red-soft text-bbc-red dark:bg-red-500/15 dark:text-red-300',
    emerald: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
    slate: 'bg-white/60 text-ink-muted dark:bg-white/5 dark:text-slate-300',
  };
  return (
    <span className={`chip tabular-nums ${tones[tone] || tones.red}`}>
      {label} {Math.round(Number(value) * 100)}%
    </span>
  );
}
