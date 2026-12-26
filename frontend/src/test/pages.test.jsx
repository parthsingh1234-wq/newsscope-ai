import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import App from '../App.jsx';
import TrendingPage from '../pages/TrendingPage.jsx';
import CoverageComparisonPage from '../pages/CoverageComparisonPage.jsx';
import SettingsPage from '../pages/SettingsPage.jsx';
import BookmarksPage from '../pages/BookmarksPage.jsx';
import ExplorePage from '../pages/ExplorePage.jsx';
import NewsFeedPage from '../pages/NewsFeedPage.jsx';
import ArticleBriefModal from '../components/ArticleBriefModal.jsx';
import { api } from '../services/api.js';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

vi.mock('../services/api.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      health: vi.fn(),
      getAnalytics: vi.fn(),
      listArticles: vi.fn(),
      getArticle: vi.fn(),
      getArticleSummary: vi.fn(),
      search: vi.fn(),
      listEvents: vi.fn(),
      getEvent: vi.fn(),
      getComparison: vi.fn(),
      getTrending: vi.fn(),
      getSources: vi.fn(),
      getSourceStatus: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      me: vi.fn(),
      getBookmarks: vi.fn(),
      addBookmark: vi.fn(),
      removeBookmark: vi.fn(),
      adminCollect: vi.fn(),
      adminReprocess: vi.fn(),
    },
  };
});

const nowIso = new Date().toISOString();

const article = {
  id: 42,
  title: 'India and China agree to resume border talks',
  summary: 'Senior officials will meet next week, according to a joint statement.',
  url: 'https://www.bbc.co.uk/news/articles/abc123',
  canonical_url: 'https://www.bbc.co.uk/news/articles/abc123',
  author: null,
  category: 'World',
  language: 'en',
  tags: [],
  thumbnail_url: null,
  published_at: nowIso,
  collected_at: nowIso,
  source: { id: 1, name: 'BBC News', slug: 'bbc-news', country: 'United Kingdom', region: 'global', website_url: 'https://www.bbc.co.uk' },
  duplicate_of_id: null,
  is_duplicate: false,
};

const event = {
  id: 5,
  title: 'Anti-drone zones declared at UK defence sites',
  description: 'Restrictions follow reported drone sightings near military bases.',
  category: 'Conflict & Security',
  first_reported_at: nowIso,
  last_updated_at: nowIso,
  article_count: 2,
  publisher_count: 2,
};

function renderApp(ui, { route = '/' } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>{ui}</AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.getSourceStatus.mockResolvedValue({ sources: [], summary: { total: 0, active: 0, unavailable: 0, error: 0, unknown: 0 }, latest_collection_at: null });
  api.getSources.mockResolvedValue([
    { ...article.source, feed_url: 'https://feeds.bbci.co.uk/news/rss.xml', source_type: 'rss', integration_type: 'rss', enabled: true, status: 'active' },
  ]);
  api.listEvents.mockResolvedValue({ items: [event], total: 1, page: 1, page_size: 12, pages: 1 });
  api.listArticles.mockResolvedValue({ items: [article], total: 1, page: 1, page_size: 12, pages: 1 });
});

describe('TrendingPage', () => {
  it('renders topics from the API, expands underlying reports, and refetches on window change', async () => {
    api.getTrending.mockResolvedValue({
      window_hours: 24,
      generated_at: nowIso,
      topics: [
        {
          topic: 'Narendra Modi',
          article_count: 4,
          publisher_count: 3,
          score: 9.2,
          category: 'Politics',
          latest_at: nowIso,
          publishers: ['BBC News', 'NDTV'],
          articles: [
            { id: 7, title: 'Modi meets state leaders over monsoon relief', publisher: 'BBC News', url: 'https://example.com/story', published_at: nowIso, category: 'Politics' },
          ],
        },
      ],
    });

    renderApp(<TrendingPage />);
    expect(await screen.findByText('Narendra Modi')).toBeInTheDocument();
    expect(api.getTrending).toHaveBeenCalledWith({ window_hours: 24, limit: 15 });
    expect(screen.queryByText('Modi meets state leaders over monsoon relief')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Narendra Modi/ }));
    const link = screen.getByRole('link', { name: 'Modi meets state leaders over monsoon relief' });
    expect(link).toHaveAttribute('href', 'https://example.com/story');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: /explore related coverage/i })).toHaveAttribute('href', '/explore?q=Narendra%20Modi');

    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(api.getTrending).toHaveBeenLastCalledWith({ window_hours: 168, limit: 15 }));
  });
});

describe('CoverageComparisonPage', () => {
  it('renders shared, exclusive and differing claims with source links and disclaimer', async () => {
    api.getComparison.mockResolvedValue({
      event_id: 5,
      title: event.title,
      generated_at: nowIso,
      disclaimer: 'Automated comparison of the collected sample only. It does not rate or label any publisher as biased.',
      publishers: [
        {
          source_id: 1,
          source_name: 'BBC News',
          country: 'United Kingdom',
          article_count: 1,
          first_reported_at: nowIso,
          last_reported_at: nowIso,
          articles: [article],
          framing_keywords: ['drone', 'defence'],
        },
        {
          source_id: 2,
          source_name: 'Sky News',
          country: 'United Kingdom',
          article_count: 1,
          first_reported_at: nowIso,
          last_reported_at: nowIso,
          articles: [{ ...article, id: 43, title: 'Anti-drone zones around RAF bases', source: { ...article.source, id: 2, name: 'Sky News', slug: 'sky-news' }, url: 'https://news.sky.com/story' }],
          framing_keywords: ['restrictions'],
        },
      ],
      common_topics: [{ term: 'drone', publisher_count: 2, article_count: 2, publishers: ['BBC News', 'Sky News'] }],
      shared_claims: [
        {
          text: 'Restrictions cover more than 150 UK defence sites.',
          publishers: ['BBC News', 'Sky News'],
          article_ids: [42, 43],
          sources: [{ article_id: 42, title: article.title, publisher: 'BBC News', url: article.url, published_at: nowIso }],
        },
      ],
      exclusive_claims: [
        { text: 'Ministry of Defence said the measures are precautionary.', publisher: 'Sky News', article_id: 43, url: 'https://news.sky.com/story', note: 'Reported by a single publisher in the collected sample.' },
      ],
      differing_accounts: [
        {
          topic_terms: ['sites', 'defence'],
          accounts: [
            { text: 'Restrictions cover 150 defence sites.', publisher: 'BBC News', article_id: 42, url: article.url, published_at: nowIso },
            { text: 'Restrictions cover 160 defence sites.', publisher: 'Sky News', article_id: 43, url: 'https://news.sky.com/story', published_at: nowIso },
          ],
          note: 'Reports differ on a detail. This is not a judgment about which account is correct.',
        },
      ],
      timeline: [{ article_id: 42, title: article.title, publisher: 'BBC News', published_at: nowIso, url: article.url }],
      entities: ['United Kingdom', 'Ministry of Defence'],
    });

    renderApp(
      <Routes>
        <Route path="/comparison/:eventId" element={<CoverageComparisonPage />} />
      </Routes>,
      { route: '/comparison/5' },
    );

    expect(await screen.findByText('Restrictions cover more than 150 UK defence sites.')).toBeInTheDocument();
    expect(screen.getByText(/does not rate or label any publisher as biased/i)).toBeInTheDocument();
    expect(screen.getByText('Ministry of Defence said the measures are precautionary.')).toBeInTheDocument();
    expect(screen.getByText('Restrictions cover 150 defence sites.')).toBeInTheDocument();
    expect(screen.getByText('Restrictions cover 160 defence sites.')).toBeInTheDocument();
    expect(screen.getAllByText(/This is not a judgment about which account is correct/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/does not decide which account is correct/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Anti-drone zones around RAF bases/i })).toHaveAttribute('href', 'https://news.sky.com/story');
    expect(screen.getByRole('link', { name: 'Open event cluster' })).toHaveAttribute('href', '/events/5');
    expect(api.getComparison).toHaveBeenCalledWith('5');
  });
});

describe('SettingsPage', () => {
  it('shows backend health and source status, and guards admin actions with an unsaved key', async () => {
    api.health.mockResolvedValue({
      status: 'ok',
      version: '1.0.0',
      environment: 'test',
      dependencies: {
        database: { status: 'ok', articles: 359, events: 3, sources: 14 },
        embeddings: { requested_mode: 'lightweight', active_backend: 'lightweight_hashing', model: 'hashing-vectorizer-384', dimensions: 384, fallback_active: true, load_error: null },
        ai_provider: { configured: false, provider: 'none', mode: 'local_extractive_fallback' },
      },
    });
    api.getSourceStatus.mockResolvedValue({
      sources: [
        { id: 1, name: 'BBC News', slug: 'bbc-news', country: 'United Kingdom', region: 'global', website_url: 'https://www.bbc.co.uk', feed_url: 'https://feeds.bbci.co.uk/news/rss.xml', integration_type: 'rss', enabled: true, status: 'active', last_checked: nowIso, last_successful_collection: nowIso, last_error: null, notes: null, article_count: 35 },
        { id: 2, name: 'Reuters', slug: 'reuters', country: 'United Kingdom', region: 'global', website_url: 'https://www.reuters.com', feed_url: null, integration_type: 'authorized_api', enabled: false, status: 'unavailable', last_checked: null, last_successful_collection: null, last_error: null, notes: 'No public RSS feed; requires an authorized API.', article_count: 0 },
        { id: 3, name: 'NDTV', slug: 'ndtv', country: 'India', region: 'india', website_url: 'https://www.ndtv.com', feed_url: 'https://feeds.feedburner.com/ndtvnews-top-stories', integration_type: 'rss', enabled: true, status: 'active', last_checked: nowIso, last_successful_collection: nowIso, last_error: null, notes: null, article_count: 20 },
      ],
      summary: { total: 3, active: 2, unavailable: 1, error: 0, unknown: 0 },
      latest_collection_at: nowIso,
    });
    api.adminReprocess.mockResolvedValue({
      embedding_backend: { active_backend: 'lightweight_hashing' },
      articles_embedded: 359,
      near_duplicates_flagged: 0,
      clustering: { events_created: 3, candidate_articles: 331 },
    });

    renderApp(<SettingsPage />, { route: '/settings' });

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText(/359 articles · 3 events · 14 sources/)).toBeInTheDocument();
    expect(screen.getByText('Local extractive fallback')).toBeInTheDocument();
    expect(await screen.findByText('BBC News')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Reuters/ })).toHaveAttribute('href', 'https://www.reuters.com');
    expect(screen.getByText('No public RSS feed; requires an authorized API.')).toBeInTheDocument();

    // Region filter narrows the table to Indian publishers only
    fireEvent.click(screen.getByRole('button', { name: 'India' }));
    expect(screen.queryByText('BBC News')).not.toBeInTheDocument();
    expect(screen.getByText('NDTV')).toBeInTheDocument();

    // Admin action without a key is blocked client-side
    fireEvent.click(screen.getByRole('button', { name: /reprocess & rebuild/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter the admin api key first/i);
    expect(api.adminReprocess).not.toHaveBeenCalled();

    // With a key, the request is sent and the key is never persisted
    fireEvent.change(screen.getByLabelText('Admin API key'), { target: { value: 'test-admin-key' } });
    expect(screen.getByLabelText('Admin API key')).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /reprocess & rebuild/i }));
    await waitFor(() =>
      expect(api.adminReprocess).toHaveBeenCalledWith('test-admin-key', {
        recompute_embeddings: true,
        detect_duplicates: true,
        rebuild_events: true,
      }),
    );
    expect(await screen.findByText('Reprocessing complete')).toBeInTheDocument();
    expect(screen.getByText(/359 articles re-embedded/)).toBeInTheDocument();
    expect(JSON.stringify(localStorage)).not.toContain('test-admin-key');
  });
});

describe('ExplorePage', () => {
  it('runs a hybrid search from the URL query and renders scored results', async () => {
    api.search.mockResolvedValue({
      query: 'india china talks',
      normalized_query: 'india china talks',
      total: 1,
      page: 1,
      page_size: 12,
      pages: 1,
      mode: 'hybrid',
      semantic_available: true,
      fallback_used: false,
      threshold: 0.08,
      took_ms: 12.4,
      results: [{ ...article, relevance_score: 0.82, keyword_score: 0.7, semantic_score: 0.74, matched_terms: ['india', 'china'] }],
    });

    renderApp(
      <Routes>
        <Route path="/explore" element={<ExplorePage />} />
      </Routes>,
      { route: '/explore?q=india%20china%20talks' },
    );

    const resultLink = await screen.findByRole('link', { name: article.title });
    expect(resultLink).toHaveAttribute('href', article.url);
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'SPAN' && /results? for/i.test(element.textContent) && element.textContent.includes('india china talks'),
      ),
    ).toBeInTheDocument();
    expect(api.search).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'india china talks', page: 1, page_size: 12, mode: 'hybrid', threshold: 0.08 }),
    );
    expect(api.search.mock.calls[0][0].publisher).toBeUndefined();
    expect(api.search.mock.calls[0][0].category).toBeUndefined();
    expect(screen.getByText(/Relevance 82%/)).toBeInTheDocument();
    expect(screen.getByText(/Matched:/)).toHaveTextContent('Matched: india, china');

    // Switching mode refetches with the new mode
    fireEvent.click(screen.getByRole('button', { name: 'Semantic' }));
    await waitFor(() => expect(api.search).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'semantic' })));
  });

  it('shows guidance instead of querying when no search term is present', () => {
    renderApp(
      <Routes>
        <Route path="/explore" element={<ExplorePage />} />
      </Routes>,
      { route: '/explore' },
    );
    expect(screen.getByText(/How semantic search works here/i)).toBeInTheDocument();
    expect(api.search).not.toHaveBeenCalled();
  });
});

describe('NewsFeedPage', () => {
  it('lists region articles and refetches with a category filter', async () => {
    renderApp(<NewsFeedPage region="global" eyebrow="Global News" title="World coverage" description="Global feeds" />, { route: '/global' });

    expect(await screen.findByText(article.title)).toBeInTheDocument();
    expect(await screen.findByText(/1 live feed/)).toBeInTheDocument();
    expect(api.listArticles).toHaveBeenCalledWith(expect.objectContaining({ region: 'global', page: 1, sort: 'latest' }));
    expect(api.getSources).toHaveBeenCalledWith({ region: 'global' });

    fireEvent.click(screen.getByRole('button', { name: 'Technology' }));
    await waitFor(() =>
      expect(api.listArticles).toHaveBeenLastCalledWith(expect.objectContaining({ region: 'global', category: 'Technology', page: 1 })),
    );
  });
});

describe('BookmarksPage', () => {
  it('prompts unauthenticated visitors to sign in without calling the bookmarks API', () => {
    renderApp(<BookmarksPage />, { route: '/bookmarks' });
    expect(screen.getByText('Sign in to see your bookmarks')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(api.getBookmarks).not.toHaveBeenCalled();
  });
});

describe('ArticleBriefModal', () => {
  it('shows extracted text basis, preview and publisher attribution in the AI brief', async () => {
    api.getArticleSummary.mockResolvedValue({
      article_id: 42,
      generated_by: 'ai:openrouter:nvidia/nemotron-3.5-super-vl:free',
      summary: 'WHAT HAPPENED: Officials will meet next week [1].\nWHAT REMAINS UNCLEAR: The venue is not confirmed.',
      entities: ['India', 'China'],
      content_basis: 'extracted_article_text',
      has_extracted_content: true,
      content_word_count: 812,
      content_excerpt: 'Senior officials from India and China will meet next week to resume border talks, according to people briefed on the agenda.',
      source_url: article.url,
      publisher: 'BBC News',
      caveats: 'Generated from the headline and publicly extracted text of this publisher article page.',
    });

    renderApp(<ArticleBriefModal article={article} onClose={() => {}} />);

    expect(await screen.findByText(/WHAT HAPPENED: Officials will meet next week/)).toBeInTheDocument();
    expect(screen.getByText(/Extracted text · 812 words/)).toBeInTheDocument();
    expect(screen.getByText('Publicly extracted text preview')).toBeInTheDocument();
    expect(screen.getByText(/Senior officials from India and China will meet next week/)).toBeInTheDocument();
    expect(screen.getByText(/Attributed to BBC News/i)).toBeInTheDocument();
    expect(screen.getByText('Publisher summary')).toBeInTheDocument();
    expect(api.getArticleSummary).toHaveBeenCalledWith(42);
  });

  it('labels publisher-supplied RSS article bodies honestly in the AI brief', async () => {
    api.getArticleSummary.mockResolvedValue({
      article_id: 42,
      generated_by: 'ai:openrouter:nvidia/nemotron-3.5-super-vl:free',
      summary: 'WHAT HAPPENED: Officials will meet next week [1].',
      entities: ['India', 'China'],
      content_basis: 'extracted_article_text',
      content_status: 'feed_content',
      has_extracted_content: true,
      content_word_count: 812,
      content_excerpt: 'Senior officials from India and China will meet next week to resume border talks, according to the feed body.',
      source_url: article.url,
      publisher: 'BBC News',
      caveats: "Generated from the headline and the article text supplied in this publisher's own RSS feed.",
    });

    renderApp(<ArticleBriefModal article={article} onClose={() => {}} />);

    expect(await screen.findByText(/WHAT HAPPENED: Officials will meet next week/)).toBeInTheDocument();
    expect(screen.getByText(/Feed article text · 812 words/)).toBeInTheDocument();
    expect(screen.getByText('Publisher feed text preview')).toBeInTheDocument();
    expect(screen.queryByText('Publicly extracted text preview')).not.toBeInTheDocument();
    expect(screen.getByText(/Supplied by the publisher in its own RSS feed/i)).toBeInTheDocument();
    expect(screen.queryByText(/Extracted politely from the publisher/i)).not.toBeInTheDocument();
  });

  it('labels summary-only briefs honestly when no article text was extracted', async () => {
    api.getArticleSummary.mockResolvedValue({
      article_id: 42,
      generated_by: 'local_extractive',
      summary: 'Senior officials will meet next week, according to a joint statement.',
      entities: ['India'],
      content_basis: 'publisher_summary',
      has_extracted_content: false,
      content_word_count: 0,
      content_excerpt: null,
      source_url: article.url,
      publisher: 'BBC News',
      caveats: 'Generated from this publisher headline and feed summary only.',
    });

    renderApp(<ArticleBriefModal article={article} onClose={() => {}} />);

    expect(await screen.findByText('Publisher summary only')).toBeInTheDocument();
    expect(screen.queryByText('Publicly extracted text preview')).not.toBeInTheDocument();
    expect(screen.queryByText(/Extracted text ·/)).not.toBeInTheDocument();
  });
});

describe('App routing', () => {
  it('renders the layout navigation and a not-found page for unknown routes', async () => {
    renderApp(<App />, { route: '/definitely-not-a-page' });

    expect(await screen.findByText('This page is off the radar')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    ['Overview', 'Explore News', 'Global News', 'Indian News', 'Event Clusters', 'Coverage Comparison', 'AI Analysis', 'Trending Topics', 'Bookmarks', 'Settings'].forEach(
      (label) => {
        expect(within(nav).getByRole('link', { name: new RegExp(label, 'i') })).toBeInTheDocument();
      },
    );
    expect(screen.getByRole('link', { name: /back to overview/i })).toHaveAttribute('href', '/');
    await waitFor(() => expect(api.getSourceStatus).toHaveBeenCalled());
  });
});
