import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

const STYLES = {
  success: 'border-l-emerald-600 text-emerald-800 dark:text-emerald-300',
  error: 'border-l-bbc-red text-bbc-red dark:text-red-300',
  info: 'border-l-ink-900 text-ink-800 dark:border-l-slate-200 dark:text-slate-100',
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message, type = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((items) => [...items.slice(-3), { id, message, type }]);
      setTimeout(() => remove(id), 4500);
    },
    [remove],
  );

  const value = useMemo(() => ({ push, remove }), [push, remove]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const Icon = ICONS[toast.type] || Info;
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border border-l-4 border-rule bg-white/70 p-3 text-sm shadow-overlay dark:border-white/15 dark:bg-white/5 ${
                  STYLES[toast.type] || STYLES.info
                }`}
                role="status"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="flex-1 leading-snug text-ink-800 dark:text-slate-200">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => remove(toast.id)}
                  className="rounded-sm p-0.5 text-ink-400 hover:bg-white/55 hover:text-ink-800 dark:hover:bg-white/15 dark:hover:text-white"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}
