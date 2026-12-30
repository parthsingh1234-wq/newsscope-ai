import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { DATA_REFRESHED_EVENT } from '../utils/events.js';

const RefreshContext = createContext({
  status: 'idle',
  refreshing: false,
  lastRefreshedAt: null,
  lastResult: null,
  error: null,
  triggerRefresh: async () => ({ status: 'skipped' }),
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A full collection sweep is CPU- and network-heavy (feed fetches, enrichment,
 * embeddings and clustering). Running it automatically while a laptop is on
 * battery throttles the dashboard requests that share the same CPU, so the
 * automatic sweep is skipped while unplugged. The manual Refresh button still
 * triggers it whenever the reader asks. Falls back to "plugged in" on browsers
 * without the Battery Status API.
 */
async function isOnBattery() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') {
      return false;
    }
    const battery = await navigator.getBattery();
    return Boolean(battery && battery.charging === false);
  } catch {
    return false;
  }
}

/**
 * Coordinates "fetch the latest articles on page load/reload".
 *
 * On mount (a browser reload or a fresh visit) it asks the backend to run its
 * cooldown-guarded feed refresh. If a sweep was started, it polls the status
 * endpoint and, when the sweep completes, announces it on `window` so every
 * `useApi` consumer refetches the newly collected articles.
 */
export function RefreshProvider({
  children,
  auto = true,
  autoDelayMs = 2500,
  pollIntervalMs = 1500,
  maxWaitMs = 240000,
}) {
  const [status, setStatus] = useState('idle');
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [error, setError] = useState(null);
  const inFlightRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const triggerRefresh = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;
    const task = (async () => {
      if (mountedRef.current) {
        setStatus('refreshing');
        setError(null);
      }
      try {
        let result = await api.refreshFeed();
        let waited = 0;
        while (
          (result?.status === 'started' || result?.status === 'running') &&
          waited < maxWaitMs
        ) {
          await sleep(pollIntervalMs);
          waited += pollIntervalMs;
          result = await api.getRefreshStatus();
        }
        if (result?.status === 'started' || result?.status === 'running') {
          result = { ...result, status: 'timeout' };
        }
        if (mountedRef.current) {
          setLastResult(result || null);
          if (result?.last_refresh_at) setLastRefreshedAt(result.last_refresh_at);
          if (result?.status === 'failed' || result?.status === 'error') {
            setStatus('error');
            setError(result?.error || 'Could not refresh the latest articles.');
          } else if (result?.status === 'fresh') {
            setStatus('fresh');
          } else if (result?.status === 'timeout') {
            setStatus('timeout');
          } else {
            setStatus('done');
          }
        }
        if (result?.status === 'completed') {
          window.dispatchEvent(
            new CustomEvent(DATA_REFRESHED_EVENT, {
              detail: { at: result.finished_at || new Date().toISOString(), result },
            }),
          );
        }
        return result;
      } catch (err) {
        const message = err?.message || 'Could not refresh the latest articles.';
        if (mountedRef.current) {
          setStatus('error');
          setError(message);
        }
        return { status: 'error', error: message };
      } finally {
        inFlightRef.current = null;
      }
    })();
    inFlightRef.current = task;
    return task;
  }, [pollIntervalMs, maxWaitMs]);

  useEffect(() => {
    if (!auto) return undefined;
    let cancelled = false;
    let timer = null;
    (async () => {
      if (await isOnBattery()) return;
      if (cancelled) return;
      // Give the first dashboard requests a head start before the background
      // sweep starts competing for CPU and database connections.
      timer = setTimeout(() => {
        if (!cancelled) triggerRefresh();
      }, Math.max(0, autoDelayMs));
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [auto, autoDelayMs, triggerRefresh]);

  const value = useMemo(
    () => ({
      status,
      refreshing: status === 'refreshing',
      lastRefreshedAt,
      lastResult,
      error,
      triggerRefresh,
    }),
    [status, lastRefreshedAt, lastResult, error, triggerRefresh],
  );

  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefresh() {
  return useContext(RefreshContext);
}
