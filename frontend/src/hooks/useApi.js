import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA_REFRESHED_EVENT } from '../utils/events.js';

/**
 * Small data-fetching hook with loading/error states and manual refetch.
 * `fetcher` is called on mount, whenever `deps` change, when refetch() is
 * invoked, and when a background feed refresh finishes.
 */
export function useApi(fetcher, deps = [], { immediate = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(immediate);
  const [error, setError] = useState(null);
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const onRefreshed = () => setNonce((n) => n + 1);
    window.addEventListener(DATA_REFRESHED_EVENT, onRefreshed);
    return () => window.removeEventListener(DATA_REFRESHED_EVENT, onRefreshed);
  }, []);

  useEffect(() => {
    if (!immediate) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError(null);
    Promise.resolve()
      .then(() => fetcherRef.current())
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, immediate, nonce]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  return { data, loading, error, refetch, setData };
}

export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
