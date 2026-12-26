import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  Bookmark,
  BrainCircuit,
  Compass,
  GitCompareArrows,
  Globe2,
  Landmark,
  Layers,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Radio,
  Settings,
  Sun,
  TrendingUp,
  UserRound,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { formatRelativeTime } from '../utils/format.js';
import AuthModal from './AuthModal.jsx';

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/explore', label: 'Explore News', icon: Compass },
  { to: '/global', label: 'Global News', icon: Globe2 },
  { to: '/india', label: 'Indian News', icon: Landmark },
  { to: '/events', label: 'Event Clusters', icon: Layers },
  { to: '/comparison', label: 'Coverage Comparison', icon: GitCompareArrows },
  { to: '/ai-analysis', label: 'AI Analysis', icon: BrainCircuit },
  { to: '/trending', label: 'Trending Topics', icon: TrendingUp },
  { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-600 text-white shadow-sm">
        <Radio className="h-5 w-5" strokeWidth={2.4} />
      </span>
      {!compact ? (
        <div className="leading-tight">
          <p className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">
            NewsScope <span className="text-accent-600 dark:text-accent-400">AI</span>
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">See the complete picture.</p>
        </div>
      ) : null}
    </div>
  );
}

function NavList({ onNavigate }) {
  const { bookmarkIds } = useAuth();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const showCount = item.to === '/bookmarks' && bookmarkIds.size > 0;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-accent-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-ink-800 dark:hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate">{item.label}</span>
            {showCount ? (
              <span className="rounded-full bg-accent-500/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-accent-700 dark:bg-white/15 dark:text-white">
                {bookmarkIds.size}
              </span>
            ) : null}
          </NavLink>
        );
      })}
    </nav>
  );
}

function SystemPulse() {
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getSourceStatus()
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (failed) {
    return (
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-300">
        <div className="flex items-center gap-1.5 font-semibold">
          <Activity className="h-3.5 w-3.5" /> API unreachable
        </div>
        <p className="mt-1 leading-relaxed text-amber-700/80 dark:text-amber-300/80">Free-tier backend may be waking up. Retry in a moment.</p>
      </div>
    );
  }
  if (!status) {
    return (
      <div className="animate-pulse rounded-xl border border-slate-200 p-3 dark:border-ink-700" aria-hidden="true">
        <div className="h-3 w-24 rounded bg-slate-200 dark:bg-ink-700" />
        <div className="mt-2 h-3 w-32 rounded bg-slate-200 dark:bg-ink-700" />
      </div>
    );
  }
  const active = status.summary?.active ?? 0;
  const total = status.summary?.total ?? 0;
  const unavailable = status.summary?.unavailable ?? 0;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-ink-700 dark:bg-ink-850/70">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        {active} of {total} sources live
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        {unavailable} publisher{unavailable === 1 ? '' : 's'} unavailable (no public feed).
      </p>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        Last sweep:{' '}
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {status.latest_collection_at ? formatRelativeTime(status.latest_collection_at) : 'not yet'}
        </span>
      </p>
    </div>
  );
}

export default function Layout() {
  const { theme, toggleTheme } = useTheme();
  const { user, logout, openAuthModal, bookmarkIds } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  const current = NAV_ITEMS.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );

  return (
    <div className="min-h-screen bg-ink-50 text-slate-900 dark:bg-ink-950 dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-accent-600 focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-5 dark:border-ink-800 dark:bg-ink-900 lg:flex">
        <div className="px-1">
          <Brand />
        </div>
        <div className="mt-6 flex-1 overflow-y-auto">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Intelligence</p>
          <NavList />
        </div>
        <div className="mt-4 space-y-3">
          <SystemPulse />
          <p className="px-1 text-[10px] leading-relaxed text-slate-400 dark:text-slate-500">
            Headlines link to original publishers. NewsScope stores metadata, permitted summaries and capped public article text where allowed.
          </p>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[86vw] flex-col border-r border-slate-200 bg-white px-4 py-5 dark:border-ink-800 dark:bg-ink-900">
            <div className="flex items-center justify-between px-1">
              <Brand />
              <button type="button" onClick={() => setMobileOpen(false)} className="btn-ghost px-2 py-1.5" aria-label="Close navigation">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 flex-1 overflow-y-auto">
              <NavList onNavigate={() => setMobileOpen(false)} />
            </div>
            <SystemPulse />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-ink-800 dark:bg-ink-950/85">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="btn-ghost -ml-1.5 px-2 py-1.5 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <Brand compact />
            </div>
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                {current?.label || 'NewsScope AI'}
              </span>
              <span className="hidden text-xs text-slate-400 dark:text-slate-500 xl:inline">
                / {location.pathname.startsWith('/events/') ? 'Event detail' : location.pathname.startsWith('/comparison/') ? 'Comparison' : 'Intelligence workspace'}
              </span>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="btn-ghost px-2 py-2"
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountOpen((v) => !v)}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-ink-700 dark:bg-ink-850 dark:text-slate-200 dark:hover:bg-ink-800"
                    aria-haspopup="menu"
                    aria-expanded={accountOpen}
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-600 text-[11px] font-bold uppercase text-white">
                      {user.email.slice(0, 1)}
                    </span>
                    <span className="hidden max-w-[140px] truncate sm:inline">{user.email}</span>
                  </button>
                  {accountOpen ? (
                    <div className="absolute right-0 top-full z-30 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-ink-700 dark:bg-ink-850" role="menu">
                      <div className="border-b border-slate-100 px-4 py-3 dark:border-ink-700">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          <UserRound className="h-3.5 w-3.5" /> Signed in
                        </p>
                        <p className="mt-1 truncate text-sm font-medium text-slate-800 dark:text-slate-100">{user.email}</p>
                      </div>
                      <NavLink to="/bookmarks" className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-ink-800" role="menuitem">
                        <Bookmark className="h-4 w-4" /> Bookmarks
                        {bookmarkIds.size > 0 ? <span className="ml-auto text-xs text-slate-400">{bookmarkIds.size}</span> : null}
                      </NavLink>
                      <NavLink to="/settings" className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-ink-800" role="menuitem">
                        <Settings className="h-4 w-4" /> Settings
                      </NavLink>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          logout();
                        }}
                        className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:border-ink-700 dark:text-red-400 dark:hover:bg-red-500/10"
                        role="menuitem"
                      >
                        <LogOut className="h-4 w-4" /> Sign out
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <button type="button" onClick={() => openAuthModal('login')} className="btn-primary px-3 py-1.5 text-sm">
                  <LogIn className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign in</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>

        <footer className="mx-auto w-full max-w-[1400px] px-4 pb-8 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-ink-800 dark:text-slate-400 sm:flex-row sm:items-center">
            <p>
              <span className="font-semibold text-slate-700 dark:text-slate-200">NewsScope AI</span> — See the complete picture. All articles
              link to the original publisher.
            </p>
            <p>AI summaries are generated from collected headlines and publisher summaries, plus full article text when available (publicly extracted or publisher-provided in its RSS feed), with source links. Always verify with the original publisher.</p>
          </div>
        </footer>
      </div>

      <AuthModal />
    </div>
  );
}
