import { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';

export const EXAMPLE_QUERIES = [
  'Harry Brook',
  'Artificial intelligence developments',
  'OpenAI',
  'India China border relations',
  'Indian economy',
  'Climate change',
  'Cricket World Cup',
];

export default function SearchBar({
  initialValue = '',
  onSubmit,
  placeholder = 'Search topics, people, countries, organizations or ask a question…',
  size = 'md',
  showExamples = false,
  autoFocus = false,
  submitLabel = 'Search',
}) {
  const [value, setValue] = useState(initialValue || '');

  useEffect(() => {
    setValue(initialValue || '');
  }, [initialValue]);

  const submit = (query) => {
    const cleaned = (query ?? value).trim();
    if (!cleaned) return;
    onSubmit?.(cleaned);
  };

  const large = size === 'lg';

  return (
    <div className="w-full">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className={`flex min-w-0 items-center gap-1.5 rounded-full border border-white/60 border-t-white/90 bg-white/70 shadow-glass backdrop-blur-xl transition-colors focus-within:border-bbc-red/60 focus-within:bg-white/90 focus-within:ring-4 focus-within:ring-bbc-red/10 dark:border-white/10 dark:border-t-white/20 dark:bg-slate-900/60 dark:shadow-glass-dark dark:focus-within:bg-slate-900/85 ${
          large ? 'py-1.5 pl-4 pr-1.5 sm:pl-5 sm:pr-2' : 'py-1 pl-3.5 pr-1'
        }`}
      >
        <Search className={`shrink-0 text-ink-muted dark:text-slate-400 ${large ? 'h-5 w-5' : 'h-4 w-4'}`} aria-hidden="true" />
        <input
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-label="Search news"
          maxLength={300}
          className={`w-0 min-w-0 flex-1 border-0 bg-transparent px-2 text-ink placeholder:text-ink-400 focus:outline-none focus:ring-0 dark:text-slate-100 dark:placeholder:text-slate-500 ${
            large ? 'py-3 text-base sm:text-[18px]' : 'py-2 text-sm'
          }`}
        />
        <button
          type="submit"
          disabled={!value.trim()}
          aria-label={submitLabel}
          className={`btn-primary shrink-0 ${large ? 'min-h-[44px] px-5' : 'min-h-[38px] px-4'}`}
        >
          <span>{submitLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
      {showExamples ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted dark:text-slate-400">
            Try
          </span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setValue(example);
                submit(example);
              }}
              className="rounded-full border border-white/60 bg-white/60 px-3 py-1.5 font-body text-[12px] font-medium text-ink-muted shadow-sm backdrop-blur-md transition-colors hover:border-bbc-red/40 hover:bg-white hover:text-bbc-red dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-red-400/40 dark:hover:text-red-300"
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
