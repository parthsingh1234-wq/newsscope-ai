import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bookmark,
  BrainCircuit,
  ChevronDown,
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
  Newspaper,
  Search,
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
import { DATA_REFRESHED_EVENT } from '../utils/events.js';
import AuthModal from './AuthModal.jsx';
import SearchBar from './SearchBar.jsx';

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/explore', label: 'Explore News', icon: Compass },
  { to: '/global', label: 'Global News', icon: Globe2 },
  { to: '/india', label: 'Indian News', icon: Landmark },
  { to: '/events', label: 'Event Clusters', icon: Layers },
  { to: '/comparison', label: 'Coverage Comparison', icon: GitCompareArrows },
  { to: '/ai-analysis', label: 'AI Analysis', icon: BrainCircuit },
  { to: '/ai-news', label: 'AI Assisted News', icon: Newspaper },
  { to: '/trending', label: 'Trending Topics', icon: TrendingUp },
  { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
  { to: '/settings', label: 'Settings', icon: Settings },
];

/** Layered colour orbs + grid canvas from the Stitch "Modern Glass" screen. */
function AmbientBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-24 -top-28 h-[340px] w-[340px] rounded-full bg-bbc-red/20 blur-[90px] sm:h-[520px] sm:w-[520px] sm:blur-[100px]" />
      <div className="absolute -right-24 top-12 h-[360px] w-[360px] rounded-full bg-blue-600/20 blur-[95px] sm:h-[560px] sm:w-[560px] sm:blur-[110px]" />
      <div className="absolute right-[12%] top-[48%] h-[300px] w-[300px] rounded-full bg-bbc-orange/15 blur-[90px] sm:h-[440px] sm:w-[440px] sm:blur-[100px]" />
      <div className="absolute bottom-0 left-[10%] h-[320px] w-[320px] rounded-full bg-sky-500/15 blur-[90px] sm:h-[480px] sm:w-[480px] sm:blur-[110px]" />
    </div>
  );
}

function Brand({ onClick }) {
  return (
    <Link
      to="/"
      onClick={onClick}
      aria-label="NewsScope AI homepage"
      className="inline-flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bbc-red"
    >
      <span className="inline-flex h-6 w-[68px] items-center justify-center rounded-[2px] bg-bbc-red font-display text-[13px] font-bold uppercase leading-none tracking-[0.04em] text-white">
        News
      </span>
      <span className="whitespace-nowrap font-display text-[19px] font-bold leading-none tracking-[-0.02em] text-ink dark:text-white">
        SCOPE <span className="text-bbc-red dark:text-red-300">AI</span>
      </span>
    </Link>
  );
}

function SystemPulse() {
  const [status, setStatus] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .getSourceStatus()
        .then((data) => {
          if (!active) return;
          setStatus(data);
          setFailed(false);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    };
    load();
    window.addEventListener(DATA_REFRESHED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(DATA_REFRESHED_EVENT, load);
    };
  }, []);

  if (failed) {
    return (
      <div className="flex items-start gap-2 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
        <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          <span className="font-semibold">API unreachable.</span> Free-tier backend may be waking up. Retry in a moment.
        </p>
      </div>
    );
  }
  if (!status) {
    return (
      <div className="animate-pulse space-y-2" aria-hidden="true">
        <div className="h-3 w-36 rounded-full bg-slate-900/10 dark:bg-white/10" />
        <div className="h-3 w-48 rounded-full bg-slate-900/5 dark:bg-white/5" />
      </div>
    );
  }
  const active = status.summary?.active ?? 0;
  const total = status.summary?.total ?? 0;
  const unavailable = status.summary?.unavailable ?? 0;
  return (
    <div className="text-xs leading-relaxed">
      <p className="flex items-center gap-2 font-semibold text-ink dark:text-slate-100">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
        </span>
        {active} of {total} sources live
      </p>
      <p className="mt-1 text-ink-muted dark:text-slate-400">
        {unavailable} publisher{unavailable === 1 ? '' : 's'} unavailable (no public feed). Last sweep:{' '}
        <span className="font-medium text-ink dark:text-slate-200">
          {status.latest_collection_at ? formatRelativeTime(status.latest_collection_at) : 'not yet'}
        </span>
      </p>
    </div>
  );
}

function EditionSelect({ value, onChange }) {
  return (
    <label className="relative hidden md:block">
      <span className="sr-only">Edition</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Select edition"
        className="h-10 min-w-[142px] appearance-none rounded-full border border-hairline bg-white/60 py-0 pl-3.5 pr-8 font-display text-[13px] font-semibold text-ink backdrop-blur-md focus:border-bbc-red focus:outline-none focus:ring-0 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
      >
        <option value="all">Global + India</option>
        <option value="global">Global edition</option>
        <option value="india">India edition</option>
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted dark:text-slate-400" aria-hidden="true" />
    </label>
  );
}

function NavLinks({ mobile = false, onNavigate }) {
  const { bookmarkIds } = useAuth();
  return NAV_ITEMS.map((item) => {
    const Icon = item.icon;
    const showCount = item.to === '/bookmarks' && bookmarkIds.size > 0;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={onNavigate}
        className={({ isActive }) =>
          mobile
            ? `flex items-center gap-3 rounded-full px-4 py-2.5 font-display text-[15px] font-medium transition-colors ${
                isActive
                  ? 'bg-bbc-red text-white shadow-sm'
                  : 'text-ink-muted hover:bg-white/70 hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
              }`
            : `shrink-0 whitespace-nowrap rounded-full px-3 py-2 font-display text-[13px] font-medium leading-none tracking-[-0.005em] transition-colors ${
                isActive
                  ? 'bg-bbc-red text-white shadow-sm'
                  : 'text-ink-muted hover:bg-white/70 hover:text-ink dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
              }`
        }
      >
        {mobile ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
        <span>{item.label}</span>
        {showCount ? (
          <span
            className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              mobile ? 'bg-white/20 text-white' : 'bg-bbc-red/10 text-bbc-red dark:bg-white/10 dark:text-white'
            }`}
          >
            {bookmarkIds.size}
          </span>
        ) : null}
      </NavLink>
    );
  });
}

const FOOTER_GROUPS = [
  {
    title: 'Sections',
    links: [
      { to: '/', label: 'Overview' },
      { to: '/explore', label: 'Explore News' },
      { to: '/global', label: 'Global News' },
      { to: '/india', label: 'Indian News' },
    ],
  },
  {
    title: 'Intelligence',
    links: [
      { to: '/events', label: 'Event Clusters' },
      { to: '/comparison', label: 'Coverage Comparison' },
      { to: '/ai-analysis', label: 'AI Analysis' },
      { to: '/ai-news', label: 'AI Assisted News' },
      { to: '/trending', label: 'Trending Topics' },
    ],
  },
  {
    title: 'Your account',
    links: [
      { to: '/bookmarks', label: 'Bookmarks' },
      { to: '/settings', label: 'Settings' },
    ],
  },
  {
    title: 'Coverage',
    links: [
      { to: '/global', label: 'Global publishers' },
      { to: '/india', label: 'Indian publishers' },
      { to: '/explore', label: 'Live web search' },
      { to: '/settings', label: 'Sources & status' },
    ],
  },
];

export default function Layout() {
  const { theme, toggleTheme } = useTheme();
  const { user, logout, openAuthModal } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        setAccountOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const edition = location.pathname.startsWith('/india') ? 'india' : location.pathname.startsWith('/global') ? 'global' : 'all';

  const changeEdition = (value) => {
    if (value === 'india') navigate('/india');
    else if (value === 'global') navigate('/global');
    else navigate('/');
  };

  const submitHeaderSearch = (query) => {
    setSearchOpen(false);
    navigate(`/explore?q=${encodeURIComponent(query)}`);
  };

  return (
    <div className="relative flex min-h-screen flex-col text-ink dark:text-slate-100">
      <AmbientBackground />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-bbc-red focus:px-4 focus:py-2.5 focus:font-display focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 w-full border-b border-white/50 bg-white/70 shadow-glass backdrop-blur-xl supports-[backdrop-filter]:bg-white/60 dark:border-white/10 dark:bg-slate-950/70 dark:shadow-glass-dark">
        {/* Masthead row: brand, edition and account utilities */}
        <div className="mx-auto flex min-h-[68px] max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="icon-button lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Brand />

          <div className="ml-auto flex items-center gap-2">
            <EditionSelect value={edition} onChange={changeEdition} />

            <button
              type="button"
              onClick={() => setSearchOpen((open) => !open)}
              className="icon-button focus-visible:outline focus-visible:outline-2 focus-visible:outline-bbc-red"
              aria-label={searchOpen ? 'Close search' : 'Search NewsScope AI'}
              aria-expanded={searchOpen}
              title="Search NewsScope AI"
            >
              {searchOpen ? <X className="h-[18px] w-[18px]" /> : <Search className="h-[18px] w-[18px]" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="icon-button focus-visible:outline focus-visible:outline-2 focus-visible:outline-bbc-red"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((open) => !open)}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-hairline bg-white/60 px-2.5 pl-1.5 font-display text-sm font-medium text-ink backdrop-blur-md transition-colors hover:bg-white/90 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10"
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                  aria-label="Account menu"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-bbc-red font-display text-[11px] font-bold uppercase text-white">
                    {user.email.slice(0, 1)}
                  </span>
                  <span className="hidden max-w-[132px] truncate lg:inline">{user.email}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-ink-muted dark:text-slate-400" aria-hidden="true" />
                </button>
                {accountOpen ? (
                  <div
                    className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-white/60 bg-white/90 shadow-overlay backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/95"
                    role="menu"
                  >
                    <div className="border-b border-rule px-4 py-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted dark:text-slate-400">
                        <UserRound className="h-3.5 w-3.5" /> Signed in
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-ink dark:text-slate-100">{user.email}</p>
                    </div>
                    <Link
                      to="/bookmarks"
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-muted hover:bg-bbc-red-soft hover:text-bbc-red dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                      role="menuitem"
                    >
                      <Bookmark className="h-4 w-4" /> Bookmarks
                    </Link>
                    <Link
                      to="/settings"
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-ink-muted hover:bg-bbc-red-soft hover:text-bbc-red dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                      role="menuitem"
                    >
                      <Settings className="h-4 w-4" /> Settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 border-t border-rule px-4 py-2.5 text-left text-sm text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10"
                      role="menuitem"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="btn-primary hidden h-10 px-5 sm:inline-flex"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="icon-button sm:hidden"
                  aria-label="Sign in"
                >
                  <LogIn className="h-[18px] w-[18px]" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Section navigation: frosted pill bar */}
        <div className="hidden border-t border-white/40 lg:block dark:border-white/10">
          <div className="mx-auto max-w-[1280px] px-6 py-2">
            <nav
              aria-label="Main navigation"
              className="no-scrollbar flex items-center gap-0.5 overflow-x-auto rounded-full border border-hairline bg-white/50 p-1 backdrop-blur-md dark:border-white/10 dark:bg-white/5"
            >
              <NavLinks />
            </nav>
          </div>
        </div>

        {/* Expandable search panel */}
        {searchOpen ? (
          <div className="border-t border-white/40 bg-white/70 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/80">
            <div className="mx-auto max-w-[1280px] px-4 py-4 sm:px-6">
              <p className="label">Search NewsScope AI</p>
              <SearchBar
                autoFocus
                placeholder="Search topics, people, countries, organizations or ask a question…"
                onSubmit={submitHeaderSearch}
              />
            </div>
          </div>
        ) : null}
      </header>

      {/* Mobile navigation drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 flex w-80 max-w-[88vw] flex-col border-r border-white/50 bg-white/90 shadow-glass-lg backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/95 dark:shadow-glass-dark">
            <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-4">
              <Brand onClick={() => setMobileOpen(false)} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="icon-button"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <p className="mb-2 px-4 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted dark:text-slate-400">
                Sections
              </p>
              <nav className="flex flex-col gap-0.5" aria-label="Mobile navigation">
                <NavLinks mobile onNavigate={() => setMobileOpen(false)} />
              </nav>
            </div>
            <div className="border-t border-rule px-5 py-4">
              <SystemPulse />
            </div>
          </aside>
        </div>
      ) : null}

      <main id="main-content" className="relative z-10 mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>

      {/* Solid footer for clear hierarchy */}
      <footer className="relative z-10 mt-10 w-full border-t border-slate-200/80 bg-white/95 dark:border-white/10 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-8 sm:px-6 lg:py-10">
          <div className="flex flex-col gap-4 border-b border-rule pb-6 md:flex-row md:items-start md:justify-between">
            <div>
              <Brand />
              <p className="mt-2.5 max-w-md text-sm leading-relaxed text-ink-muted dark:text-slate-400">
                See the complete picture. Global and Indian journalism, clustered, compared and grounded in its sources.
              </p>
            </div>
            <div className="md:max-w-xs">
              <p className="label">Newsroom status</p>
              <SystemPulse />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-7 border-b border-rule pb-7 md:grid-cols-4">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-2.5 font-display text-[11px] font-bold uppercase tracking-[0.08em] text-ink dark:text-slate-100">
                  {group.title}
                </p>
                <ul className="space-y-2">
                  {group.links.map((link) => (
                    <li key={`${group.title}-${link.to}-${link.label}`}>
                      <Link
                        to={link.to}
                        className="text-sm text-ink-muted transition-colors hover:text-bbc-red hover:underline hover:underline-offset-4 dark:text-slate-400 dark:hover:text-red-300"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  {group.title === 'Your account' ? (
                    user ? (
                      <li>
                        <button
                          type="button"
                          onClick={() => logout()}
                          className="text-left text-sm text-ink-muted transition-colors hover:text-bbc-red hover:underline hover:underline-offset-4 dark:text-slate-400 dark:hover:text-red-300"
                        >
                          Sign out ({user.email})
                        </button>
                      </li>
                    ) : (
                      <li>
                        <button
                          type="button"
                          onClick={() => openAuthModal('login')}
                          className="text-left text-sm text-ink-muted transition-colors hover:text-bbc-red hover:underline hover:underline-offset-4 dark:text-slate-400 dark:hover:text-red-300"
                        >
                          Sign in
                        </button>
                      </li>
                    )
                  ) : null}
                </ul>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 text-xs leading-relaxed text-ink-muted md:flex-row md:items-start md:justify-between dark:text-slate-400">
            <p>
              © {new Date().getFullYear()} NewsScope AI. Headlines link to the original publishers.
            </p>
            <p className="max-w-3xl md:text-right">
              AI summaries are generated from collected headlines and publisher summaries, plus full article text when available (publicly
              extracted or publisher-provided in its RSS feed), with source links. Always verify with the original publisher.
            </p>
          </div>
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}
