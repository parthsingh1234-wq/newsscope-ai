import { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';

export const EXAMPLE_QUERIES = [
  'India China border relations',
  'US presidential election',
  'Artificial intelligence developments',
  'Russia Ukraine war',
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
        className={`card flex items-center gap-2 p-2 ${large ? 'sm:p-2.5' : ''}`}
      >
        <Search className={`ml-2 shrink-0 text-slate-400 ${large ? 'h-5 w-5' : 'h-4 w-4'}`} aria-hidden="true" />
        <input
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-label="Search news"
          maxLength={300}
          className={`min-w-0 flex-1 border-0 bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0 dark:text-slate-100 dark:placeholder:text-slate-500 ${
            large ? 'py-2.5 text-base sm:text-lg' : 'py-2 text-sm'
          }`}
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className={`btn-primary shrink-0 ${large ? 'px-4 py-2.5 sm:px-5' : ''}`}
        >
          <span className={large ? 'hidden sm:inline' : 'hidden sm:inline'}>{submitLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
      {showExamples ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Try:</span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setValue(example);
                submit(example);
              }}
              className="chip border border-slate-200 bg-white text-slate-600 transition-colors hover:border-accent-400 hover:text-accent-700 dark:border-ink-600 dark:bg-ink-850 dark:text-slate-300 dark:hover:border-accent-500 dark:hover:text-accent-300"
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
