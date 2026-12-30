import { ChevronLeft, ChevronRight } from 'lucide-react';

function getPageItems(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const items = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => items.add(n));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((n) => items.add(n));
  const sorted = [...items].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const withEllipsis = [];
  sorted.forEach((n, idx) => {
    if (idx > 0 && n - sorted[idx - 1] > 1) withEllipsis.push(`gap-${n}`);
    withEllipsis.push(n);
  });
  return withEllipsis;
}

export default function Pagination({ page, pages, onChange, className = '' }) {
  if (!pages || pages <= 1) return null;
  const items = getPageItems(page, pages);
  return (
    <nav className={`flex flex-wrap items-center justify-center gap-1.5 ${className}`} aria-label="Pagination">
      <button
        type="button"
        className="btn-secondary px-3"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="h-4 w-4" />
        <span className="hidden sm:inline">Previous</span>
      </button>
      {items.map((item) =>
        typeof item === 'number' ? (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            aria-current={item === page ? 'page' : undefined}
            aria-label={`Page ${item}`}
            className={`h-9 min-w-9 rounded-full px-3 font-display text-sm font-semibold tabular-nums transition-colors ${
              item === page
                ? 'bg-bbc-red text-white shadow-sm'
                : 'border border-white/60 bg-white/60 text-ink-muted backdrop-blur-md hover:bg-white hover:text-bbc-red dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
          >
            {item}
          </button>
        ) : (
          <span key={item} className="px-1 text-sm text-ink-400 dark:text-slate-500">
            …
          </span>
        ),
      )}
      <button
        type="button"
        className="btn-secondary px-3"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
