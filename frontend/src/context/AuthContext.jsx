import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../services/api.js';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const { push } = useToast();
  const [token, setToken] = useState(readStoredToken);
  const [user, setUser] = useState(readStoredUser);
  const [bookmarkIds, setBookmarkIds] = useState(() => new Set());
  const [initializing, setInitializing] = useState(Boolean(readStoredToken()));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    setBookmarkIds(new Set());
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // ignore storage failures
    }
  }, []);

  const loadBookmarks = useCallback(async () => {
    try {
      const rows = await api.getBookmarks();
      setBookmarkIds(new Set(rows.map((row) => row.article_id)));
    } catch {
      setBookmarkIds(new Set());
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!token) {
      setInitializing(false);
      return undefined;
    }
    setInitializing(true);
    api
      .me()
      .then((me) => {
        if (!active) return;
        setUser(me);
        return loadBookmarks();
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setInitializing(false);
      });
    return () => {
      active = false;
    };
  }, [token, clearSession, loadBookmarks]);

  const persistSession = useCallback((data) => {
    setToken(data.access_token);
    setUser(data.user);
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    } catch {
      // ignore storage failures
    }
  }, []);

  const login = useCallback(
    async (email, password) => {
      const data = await api.login({ email, password });
      persistSession(data);
      await loadBookmarks();
      setAuthModalOpen(false);
      push(`Welcome back, ${data.user.email}`, 'success');
      return data.user;
    },
    [persistSession, loadBookmarks, push],
  );

  const register = useCallback(
    async (email, password) => {
      const data = await api.register({ email, password });
      persistSession(data);
      setBookmarkIds(new Set());
      setAuthModalOpen(false);
      push('Account created. You can now bookmark articles.', 'success');
      return data.user;
    },
    [persistSession, push],
  );

  const logout = useCallback(() => {
    clearSession();
    push('Signed out.', 'info');
  }, [clearSession, push]);

  const openAuthModal = useCallback((mode = 'login') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const isBookmarked = useCallback((articleId) => bookmarkIds.has(articleId), [bookmarkIds]);

  const toggleBookmark = useCallback(
    async (articleId) => {
      if (!token) {
        openAuthModal('login');
        return null;
      }
      const currentlySaved = bookmarkIds.has(articleId);
      try {
        if (currentlySaved) {
          await api.removeBookmark(articleId);
          setBookmarkIds((prev) => {
            const next = new Set(prev);
            next.delete(articleId);
            return next;
          });
          push('Bookmark removed.', 'info');
          return false;
        }
        await api.addBookmark(articleId);
        setBookmarkIds((prev) => new Set(prev).add(articleId));
        push('Article saved to bookmarks.', 'success');
        return true;
      } catch (error) {
        push(error.message || 'Could not update bookmark.', 'error');
        return null;
      }
    },
    [token, bookmarkIds, openAuthModal, push],
  );

  const value = useMemo(
    () => ({
      token,
      user,
      initializing,
      bookmarkIds,
      isBookmarked,
      toggleBookmark,
      login,
      register,
      logout,
      authModalOpen,
      authMode,
      openAuthModal,
      closeAuthModal,
    }),
    [
      token,
      user,
      initializing,
      bookmarkIds,
      isBookmarked,
      toggleBookmark,
      login,
      register,
      logout,
      authModalOpen,
      authMode,
      openAuthModal,
      closeAuthModal,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
