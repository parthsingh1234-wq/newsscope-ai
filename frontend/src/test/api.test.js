import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, cleanParams, http, normalizeError, TOKEN_STORAGE_KEY } from '../services/api.js';

const originalAdapter = http.defaults.adapter;

function okResponse(config, data) {
  return { data, status: 200, statusText: 'OK', headers: {}, config };
}

function httpError(config, status, data) {
  const error = new Error(`Request failed with status code ${status}`);
  error.config = config;
  error.response = { status, data, headers: {}, config };
  return error;
}

describe('api helpers', () => {
  it('cleanParams strips empty, null and undefined values but keeps falsy booleans and zero', () => {
    expect(
      cleanParams({
        page: 1,
        q: '',
        category: undefined,
        region: null,
        include_duplicates: false,
        threshold: 0,
        publisher: 'BBC News',
      }),
    ).toEqual({ page: 1, include_duplicates: false, threshold: 0, publisher: 'BBC News' });
  });

  it('normalizes HTTP, rate-limit, validation and network errors', () => {
    const notFound = normalizeError({ response: { status: 404, data: { detail: 'Article not found.' } } });
    expect(notFound).toBeInstanceOf(ApiError);
    expect(notFound.status).toBe(404);
    expect(notFound.message).toBe('Article not found.');

    const validation = normalizeError({
      response: { status: 422, data: { detail: [{ msg: 'field required' }, { msg: 'too short' }] } },
    });
    expect(validation.message).toBe('field required; too short');

    const limited = normalizeError({ response: { status: 429, data: { detail: 'Slow down' } } });
    expect(limited.code).toBe('RATE_LIMITED');
    expect(limited.status).toBe(429);

    const timeout = normalizeError({ code: 'ECONNABORTED', message: 'timeout of 45000ms exceeded' });
    expect(timeout.code).toBe('TIMEOUT');
    expect(timeout.message).toMatch(/waking up|timed out/i);

    const offline = normalizeError(new Error('Network Error'));
    expect(offline.code).toBe('NETWORK_ERROR');
    expect(offline.status).toBe(0);
  });
});

describe('api client requests', () => {
  let calls;

  beforeEach(() => {
    calls = [];
    localStorage.clear();
    http.defaults.adapter = async (config) => {
      calls.push(config);
      return okResponse(config, { ok: true });
    };
  });

  afterEach(() => {
    http.defaults.adapter = originalAdapter;
    vi.useRealTimers();
  });

  it('drops empty params before sending search requests', async () => {
    await api.search({ q: 'india china', page: 2, category: '', publisher: undefined, mode: 'hybrid' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/search');
    expect(calls[0].method).toBe('get');
    expect(calls[0].params).toEqual({ q: 'india china', page: 2, mode: 'hybrid' });
  });

  it('attaches the stored JWT as a Bearer token', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'test-token-123');
    await api.getBookmarks();
    expect(calls[0].url).toBe('/bookmarks');
    expect(calls[0].headers.Authorization).toBe('Bearer test-token-123');
  });

  it('sends the admin key header and JSON body for admin actions', async () => {
    await api.adminCollect('super-secret', { source_slugs: ['bbc-news'] });
    expect(calls[0].url).toBe('/admin/collect');
    expect(calls[0].method).toBe('post');
    expect(calls[0].headers['X-Admin-Key']).toBe('super-secret');
    expect(calls[0].data).toBe(JSON.stringify({ source_slugs: ['bbc-news'] }));
    // Collection now includes polite public-page extraction, so admin calls use a longer timeout.
    expect(calls[0].timeout).toBe(300000);

    await api.adminReprocess('super-secret', { rebuild_events: true });
    expect(calls[1].url).toBe('/admin/reprocess');
    expect(calls[1].data).toBe(JSON.stringify({ rebuild_events: true }));
    expect(calls[1].timeout).toBe(300000);
  });

  it('triggers the feed refresh with POST and polls its status with GET', async () => {
    await api.refreshFeed();
    expect(calls[0].url).toBe('/feed/refresh');
    expect(calls[0].method).toBe('post');

    await api.getRefreshStatus();
    expect(calls[1].url).toBe('/feed/refresh/status');
    expect(calls[1].method).toBe('get');
  });

  it('calls the AI news endpoints and never retries the paid web-search POST', async () => {
    await api.aiNewsStatus();
    expect(calls[0].url).toBe('/ai/news/status');
    expect(calls[0].method).toBe('get');

    await api.aiNewsSearch({ query: 'defence news', max_results: 8 });
    expect(calls[1].url).toBe('/ai/news/search');
    expect(calls[1].method).toBe('post');
    expect(calls[1].data).toBe(JSON.stringify({ query: 'defence news', max_results: 8 }));
    expect(calls[1].timeout).toBe(150000);

    http.defaults.adapter = async (config) => {
      calls.push(config);
      const error = new Error('Network Error');
      error.code = 'ERR_NETWORK';
      throw error;
    };
    await expect(api.aiNewsSearch({ query: 'elections' })).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    // One successful call above plus one failed attempt — no automatic retry that could bill twice.
    expect(calls.filter((call) => call.url === '/ai/news/search')).toHaveLength(2);
  });

  it('surfaces backend error details without retrying 4xx responses', async () => {
    http.defaults.adapter = async (config) => {
      calls.push(config);
      throw httpError(config, 404, { detail: 'Event not found.' });
    };
    await expect(api.getEvent(999)).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      message: 'Event not found.',
    });
    expect(calls).toHaveLength(1);
  });

  it('retries a GET once on a transient network failure and then succeeds', async () => {
    vi.useFakeTimers();
    let attempt = 0;
    http.defaults.adapter = async (config) => {
      calls.push(config);
      attempt += 1;
      if (attempt === 1) {
        const error = new Error('Network Error');
        error.code = 'ERR_NETWORK';
        throw error;
      }
      return okResponse(config, { total_events: 3 });
    };
    const pending = api.getAnalytics();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(pending).resolves.toEqual({ total_events: 3 });
    expect(calls).toHaveLength(2);

    // /health is never retried (cold-start probe should fail fast)
    calls = [];
    http.defaults.adapter = async (config) => {
      calls.push(config);
      const error = new Error('Network Error');
      error.code = 'ERR_NETWORK';
      throw error;
    };
    await expect(api.health()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(calls).toHaveLength(1);
  });

  it('gives dashboard reads cold-start-friendly timeouts and retries gateway startup errors', async () => {
    vi.useFakeTimers();
    await api.getAnalytics();
    expect(calls[0].timeout).toBe(90000);
    await api.getTrending({ limit: 7 });
    expect(calls[1].timeout).toBe(90000);
    await api.listArticles({ page: 1 });
    expect(calls[2].timeout).toBe(60000);

    calls = [];
    let attempt = 0;
    http.defaults.adapter = async (config) => {
      calls.push(config);
      attempt += 1;
      if (attempt <= 2) throw httpError(config, 503, { detail: 'Service is starting' });
      return okResponse(config, { total_articles: 5 });
    };
    const pending = api.getAnalytics();
    await vi.advanceTimersByTimeAsync(7000);
    await expect(pending).resolves.toEqual({ total_articles: 5 });
    expect(calls).toHaveLength(3);
  });

  it('does not retry POST requests such as admin actions', async () => {
    let attempt = 0;
    http.defaults.adapter = async (config) => {
      calls.push(config);
      attempt += 1;
      const error = new Error('Network Error');
      error.code = 'ERR_NETWORK';
      throw error;
    };
    await expect(api.adminCollect('key')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(attempt).toBe(1);
    expect(calls).toHaveLength(1);
  });
});
