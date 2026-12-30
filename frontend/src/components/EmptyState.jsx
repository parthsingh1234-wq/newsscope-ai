import { Inbox as InboxIcon } from 'lucide-react';

export default function EmptyState({ icon: Icon = InboxIcon, title, description, action, children }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/50 border-t-white/80 bg-white/55 px-6 py-14 text-center shadow-glass backdrop-blur-xl dark:border-white/10 dark:border-t-white/20 dark:bg-slate-900/50 dark:shadow-glass-dark">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-bbc-red-soft text-bbc-red dark:bg-red-500/15 dark:text-red-300">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-display text-[22px] font-semibold leading-snug tracking-[-0.015em] text-ink dark:text-white">
        {title}
      </h3>
      {description ? (
        <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted dark:text-slate-400">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
      {children}
    </div>
  );
}
