import { motion } from 'framer-motion';

const ACCENTS = {
  blue: 'text-bbc-red bg-bbc-red-soft/80 dark:bg-red-500/15 dark:text-red-300',
  emerald: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300',
  violet: 'text-ink bg-white/70 dark:bg-white/10 dark:text-slate-100',
};

export default function StatCard({ icon: Icon, label, value, hint, accent = 'blue', delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className="card-solid flex items-start gap-3 p-4"
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          ACCENTS[accent] || ACCENTS.blue
        }`}
      >
        {Icon ? <Icon className="h-5 w-5" aria-hidden="true" /> : null}
      </div>
      <div className="min-w-0">
        <p className="font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-ink-muted dark:text-slate-400">
          {label}
        </p>
        <p className="mt-1.5 font-display text-[28px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink dark:text-white">
          {value}
        </p>
        {hint ? (
          <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-ink-muted dark:text-slate-400">{hint}</p>
        ) : null}
      </div>
    </motion.div>
  );
}
