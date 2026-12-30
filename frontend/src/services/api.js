import axios from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
export const TOKEN_STORAGE_KEY = 'newsscope_token';
export const USER_STORAGE_KEY = 'newsscope_user';

export class ApiError extends Error {
  constructor(message, status = 0, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// The API is deployed on a free tier that can take 30-60s to wake from sleep, so
// read requests allow a generous first-byte budget instead of failing mid-boot.
export const http = axios.create({
  baseURL: API_URL,
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
});

http.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // localStorage may be unavailable in some embedded contexts
  }
  return config;
});

export function cleanParams(params = {}) {
  const cleaned = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    cleaned[key] = value;
  });
  return cleaned;
}

export function normalizeError(error) {
  if (error instanceof ApiError) return error;
  if (error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message || '')) {
    return new ApiError(
      'The request timed out. The free-tier backend may be waking up from sleep — please try again in a moment.',
      0,
      'TIMEOUT',
    );
  }
  if (!error?.response) {
    return new ApiError(
      'Unable to reach the NewsScope AI API. The free-tier backend may be waking up — please retry shortly.',
      0,
      'NETWORK_ERROR',
    );
  }
  const { status, data } = error.response;
  let detail = data?.detail;
  if (Array.isArray(detail)) {
    detail = detail.map((item) => item.msg || 'Invalid input').join('; ');
  }
  if (status === 429) {
    return new ApiError(detail || 'Rate limit exceeded. Please wait a moment and try again.', status, 'RATE_LIMITED');
  }
  if (status === 401 && !detail) {
    detail = 'Authentication required.';
  }
  return new ApiError(detail || `Request failed with status ${status}.`, status, `HTTP_${status}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Proxy/edge responses while a sleeping free-tier instance is still starting.
const GATEWAY_RETRY_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [1800, 5000];

async function request(path, { method = 'GET', params, data, headers, retry = true, timeout } = {}) {
  const attempt = async () =>
    http.request({
      url: path,
      method,
      params: params ? cleanParams(params) : undefined,
      data,
      headers,
      ...(timeout ? { timeout } : {}),
    });

  let lastError;
  for (let tries = 0; ; tries += 1) {
    try {
      const response = await attempt();
      return response.data;
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;
      const gatewayStarting = GATEWAY_RETRY_STATUSES.has(status);
      const transient =
        !error?.response || error?.code === 'ECONNABORTED' || error?.code === 'ERR_NETWORK' || gatewayStarting;
      // Idempotent GETs get one retry on a timeout/network blip, and up to two
      // spaced retries when the edge proxy reports the backend is still starting.
      const maxRetries = gatewayStarting ? 2 : 1;
      if (!retry || !transient || method !== 'GET' || tries >= maxRetries) break;
      await sleep(RETRY_DELAYS_MS[tries] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1]);
    }
  }
  throw normalizeError(lastError);
}

export const api = {
  health: () => request('/health', { retry: false }),
  refreshFeed: () => request('/feed/refresh', { method: 'POST', retry: false, timeout: 20000 }),
  getRefreshStatus: () => request('/feed/refresh/status', { retry: false }),
  // Analytics and trending run entity extraction over recent coverage, so they
  // need more time than lightweight reads on a just-woken free-tier instance.
  getAnalytics: () => request('/analytics', { timeout: 90000 }),
  listArticles: (params = {}) => request('/articles', { params }),
  getArticle: (id) => request(`/articles/${id}`),
  // These two endpoints can call an LLM (local CPU Ollama can take up to a minute),
  // so they use a longer client timeout than the normal API calls.
  getArticleSummary: (id) => request(`/articles/${id}/summary`, { timeout: 190000 }),
  search: (params = {}) => request('/search', { params }),
  listEvents: (params = {}) => request('/events', { params }),
  getEvent: (id) => request(`/events/${id}`, { timeout: 190000 }),
  getComparison: (id) => request(`/events/${id}/comparison`),
  getTrending: (params = {}) => request('/trending', { params, timeout: 90000 }),
  getSources: (params = {}) => request('/sources', { params }),
  getSourceStatus: () => request('/sources/status'),

  // AI-assisted live web news search (OpenRouter web plugin). Never retried
  // automatically because each live search can be billed by OpenRouter.
  aiNewsStatus: () => request('/ai/news/status'),
  aiNewsSearch: (payload) =>
    request('/ai/news/search', { method: 'POST', data: payload, retry: false, timeout: 150000 }),

  register: (payload) => request('/auth/register', { method: 'POST', data: payload, retry: false }),
  login: (payload) => request('/auth/login', { method: 'POST', data: payload, retry: false }),
  me: () => request('/auth/me', { retry: false }),

  getBookmarks: () => request('/bookmarks', { retry: false }),
  addBookmark: (articleId) =>
    request('/bookmarks', { method: 'POST', data: { article_id: articleId }, retry: false }),
  removeBookmark: (articleId) =>
    request(`/bookmarks/${articleId}`, { method: 'DELETE', retry: false }),

  adminCollect: (adminKey, payload = null) =>
    request('/admin/collect', {
      method: 'POST',
      data: payload,
      headers: { 'X-Admin-Key': adminKey },
      retry: false,
      timeout: 300000,
    }),
  adminReprocess: (adminKey, payload = {}) =>
    request('/admin/reprocess', {
      method: 'POST',
      data: payload,
      headers: { 'X-Admin-Key': adminKey },
      retry: false,
      timeout: 300000,
    }),
};
