import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RefreshProvider, useRefresh } from '../context/RefreshContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { api } from '../services/api.js';

vi.mock('../services/api.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      refreshFeed: vi.fn(),
      getRefreshStatus: vi.fn(),
      getAnalytics: vi.fn(),
    },
  };
});

const nowIso = new Date().toISOString();

function Consumer() {
  const { status, refreshing, triggerRefresh, lastResult, error } = useRefresh();
  const analytics = useApi(() => api.getAnalytics(), []);
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="refreshing">{String(refreshing)}</span>
      <span data-testid="inserted">{String(lastResult?.articles_inserted ?? '')}</span>
      <span data-testid="error">{error || ''}</span>
      <span data-testid="total">{String(analytics.data?.total_articles ?? '')}</span>
      <button type="button" onClick={() => triggerRefresh()}>
        manual refresh
      </button>
    </div>
  );
}

function renderProvider(props = {}) {
  return render(
    <RefreshProvider pollIntervalMs={5} autoDelayMs={0} {...props}>
      <Consumer />
    </RefreshProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RefreshProvider', () => {
  it('fetches latest articles on mount, polls until complete, and refetches page data', async () => {
    api.refreshFeed.mockResolvedValue({ status: 'started', running: true, started_at: nowIso });
    api.getRefreshStatus
      .mockResolvedValueOnce({ status: 'running', running: true, started_at: nowIso })
      .mockResolvedValueOnce({
        status: 'completed',
        running: false,
        articles_inserted: 3,
        articles_fetched: 12,
        last_refresh_at: nowIso,
        finished_at: nowIso,
      });
    api.getAnalytics
      .mockResolvedValueOnce({ total_articles: 10 })
      .mockResolvedValueOnce({ total_articles: 13 });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('done'));
    expect(api.refreshFeed).toHaveBeenCalledTimes(1);
    expect(api.getRefreshStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('inserted')).toHaveTextContent('3');
    expect(screen.getByTestId('refreshing')).toHaveTextContent('false');
    // The completion event made useApi refetch and pick up the new articles.
    await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('13'));
    expect(api.getAnalytics).toHaveBeenCalledTimes(2);
  });

  it('does not poll or refetch when the backend reports a recent sweep (fresh)', async () => {
    api.refreshFeed.mockResolvedValue({
      status: 'fresh',
      running: false,
      last_refresh_at: nowIso,
      cooldown_remaining_seconds: 80,
    });
    api.getAnalytics.mockResolvedValue({ total_articles: 10 });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('fresh'));
    expect(api.getRefreshStatus).not.toHaveBeenCalled();
    expect(api.getAnalytics).toHaveBeenCalledTimes(1);
  });

  it('surfaces refresh failures and lets a manual retry run again', async () => {
    api.refreshFeed.mockResolvedValueOnce({ status: 'started', running: true, started_at: nowIso });
    api.getRefreshStatus.mockResolvedValueOnce({
      status: 'failed',
      running: false,
      error: 'RuntimeError: feeds unreachable',
    });
    api.getAnalytics.mockResolvedValue({ total_articles: 10 });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('error'));
    expect(screen.getByTestId('error')).toHaveTextContent('feeds unreachable');

    api.refreshFeed.mockResolvedValueOnce({
      status: 'fresh',
      running: false,
      last_refresh_at: nowIso,
    });
    fireEvent.click(screen.getByRole('button', { name: /manual refresh/i }));

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('fresh'));
    expect(api.refreshFeed).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('error')).toHaveTextContent('');
  });

  it('skips the automatic sweep on battery power but still allows a manual refresh', async () => {
    const getBattery = vi.fn().mockResolvedValue({ charging: false, level: 0.42 });
    Object.defineProperty(navigator, 'getBattery', { configurable: true, value: getBattery });
    api.refreshFeed.mockResolvedValue({ status: 'fresh', running: false, last_refresh_at: nowIso });
    api.getAnalytics.mockResolvedValue({ total_articles: 10 });

    try {
      renderProvider();

      await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('10'));
      expect(getBattery).toHaveBeenCalledTimes(1);
      expect(api.refreshFeed).not.toHaveBeenCalled();
      expect(screen.getByTestId('status')).toHaveTextContent('idle');

      fireEvent.click(screen.getByRole('button', { name: /manual refresh/i }));
      await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('fresh'));
      expect(api.refreshFeed).toHaveBeenCalledTimes(1);
    } finally {
      delete navigator.getBattery;
    }
  });

  it('waits for a manual trigger when auto refresh is disabled', async () => {
    api.refreshFeed.mockResolvedValue({ status: 'fresh', running: false, last_refresh_at: nowIso });
    api.getAnalytics.mockResolvedValue({ total_articles: 4 });

    renderProvider({ auto: false });
    await waitFor(() => expect(screen.getByTestId('total')).toHaveTextContent('4'));
    expect(api.refreshFeed).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /manual refresh/i }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('fresh'));
    expect(api.refreshFeed).toHaveBeenCalledTimes(1);
  });
});
