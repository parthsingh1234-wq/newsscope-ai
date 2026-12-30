export default function PageHeader({ icon: Icon, eyebrow, title, description, actions, children }) {
  return (
    <header className="relative mb-7 overflow-hidden rounded-2xl border border-white/50 border-t-white/80 bg-white/60 px-5 py-6 shadow-glass backdrop-blur-xl dark:border-white/10 dark:border-t-white/20 dark:bg-slate-900/55 dark:shadow-glass-dark sm:px-7 sm:py-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-bbc-red/10 blur-3xl"
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 max-w-4xl">
          {eyebrow ? (
            <p className="flex items-center gap-2 font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-red dark:text-red-300">
              {Icon ? (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-bbc-red-soft dark:bg-red-500/15">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              ) : null}
              {eyebrow}
            </p>
          ) : null}
          <h1 className="mt-3 text-balance font-display text-[30px] font-bold leading-[1.1] tracking-[-0.025em] text-ink dark:text-white sm:text-[40px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-3 max-w-3xl text-pretty font-body text-[16px] leading-[1.55] text-ink-muted dark:text-slate-300">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children ? <div className="relative mt-5">{children}</div> : null}
    </header>
  );
}
