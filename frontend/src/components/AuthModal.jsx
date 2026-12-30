import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Mail, Radio, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Spinner } from './Loading.jsx';

export default function AuthModal() {
  const { authModalOpen, authMode, closeAuthModal, login, register, openAuthModal } = useAuth();
  const [mode, setMode] = useState(authMode || 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authMode || 'login');
      setError('');
      setPassword('');
      setConfirm('');
    }
  }, [authModalOpen, authMode]);

  useEffect(() => {
    if (!authModalOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, closeAuthModal]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'register') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirm) {
        setError('Passwords do not match.');
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(email.trim(), password);
      }
    } catch (err) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setConfirm('');
    openAuthModal(next);
  };

  return (
    <AnimatePresence>
      {authModalOpen ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAuthModal();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'login' ? 'Sign in' : 'Create account'}
        >
          <motion.div
            initial={{ y: 16, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 12, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-white/60 border-t-white/90 bg-white/90 shadow-overlay backdrop-blur-2xl dark:border-white/10 dark:border-t-white/20 dark:bg-slate-900/90"
          >
            <div className="relative px-6 pb-5 pt-6">
              <button
                type="button"
                onClick={closeAuthModal}
                className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-bbc-red-soft hover:text-bbc-red dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
              <p className="flex items-center gap-2 font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-red dark:text-red-300">
                <Radio className="h-3.5 w-3.5" /> NewsScope AI account
              </p>
              <h2 className="mt-3 font-display text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-ink dark:text-white">
                {mode === 'login' ? 'Sign in to sync bookmarks' : 'Create your free account'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted dark:text-slate-300">
                Bookmarks are private to your account. Reading and search stay open to everyone.
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4 px-6 pb-6 pt-1" noValidate>
              <div className="flex gap-2 rounded-full border border-rule bg-white/60 p-1 dark:border-white/10 dark:bg-white/5" role="tablist">
                {['login', 'register'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={mode === option}
                    onClick={() => switchMode(option)}
                    className={`flex-1 rounded-full px-4 py-2 font-display text-sm font-semibold transition-colors ${
                      mode === option
                        ? 'bg-bbc-red text-white shadow-sm'
                        : 'text-ink-muted hover:text-ink dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {option === 'login' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="auth-email" className="label">
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="input pl-10"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="input pl-10"
                    placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
                  />
                </div>
              </div>

              {mode === 'register' ? (
                <div>
                  <label htmlFor="auth-confirm" className="label">
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                    <input
                      id="auth-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      className="input pl-10"
                      placeholder="Repeat your password"
                    />
                  </div>
                </div>
              ) : null}

              {error ? (
                <p className="rounded-xl border border-bbc-red/20 bg-bbc-red-soft px-3.5 py-2.5 text-sm text-bbc-red dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-300" role="alert">
                  {error}
                </p>
              ) : null}

              <button type="submit" disabled={busy} className="btn-primary w-full py-3.5">
                {busy ? <Spinner className="h-4 w-4" /> : null}
                {mode === 'login' ? 'Sign in' : 'Create account'}
              </button>

              <p className="text-center text-xs leading-relaxed text-ink-muted dark:text-slate-400">
                Accounts are stored in the NewsScope database with PBKDF2-hashed passwords. Free tier only — use a password you
                don&apos;t reuse elsewhere.
              </p>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
