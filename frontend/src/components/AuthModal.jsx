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
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/65 p-4 backdrop-blur-sm"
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
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-ink-700 dark:bg-ink-900"
          >
            <div className="relative border-b border-slate-200 bg-gradient-to-br from-ink-900 to-ink-800 px-6 py-6 text-white dark:border-ink-700">
              <button
                type="button"
                onClick={closeAuthModal}
                className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-accent-300">
                <Radio className="h-4 w-4" /> NewsScope AI account
              </div>
              <h2 className="mt-2 text-xl font-bold">{mode === 'login' ? 'Sign in to sync bookmarks' : 'Create your free account'}</h2>
              <p className="mt-1 text-sm text-slate-300">
                Bookmarks are private to your account. Reading and search stay open to everyone.
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4 px-6 py-5" noValidate>
              <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-ink-850">
                {['login', 'register'].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => switchMode(option)}
                    className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      mode === option
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-ink-700 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="input pl-9"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="input pl-9"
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
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      className="input pl-9"
                      placeholder="Repeat your password"
                    />
                  </div>
                </div>
              ) : null}

              {error ? (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300" role="alert">
                  {error}
                </p>
              ) : null}

              <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
                {busy ? <Spinner className="h-4 w-4" /> : null}
                {mode === 'login' ? 'Sign in' : 'Create account'}
              </button>

              <p className="text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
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
