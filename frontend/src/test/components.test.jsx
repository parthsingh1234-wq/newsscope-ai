import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SearchBar, { EXAMPLE_QUERIES } from '../components/SearchBar.jsx';
import Pagination from '../components/Pagination.jsx';
import ArticleCard from '../components/ArticleCard.jsx';
import EventCard from '../components/EventCard.jsx';
import ErrorState from '../components/ErrorState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { ApiError } from '../services/api.js';
import { ToastProvider } from '../context/ToastContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';

function renderWithProviders(ui, { route = '/' } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const article = {
  id: 42,
  title: 'India and China agree to resume border talks',
  summary: 'Senior officials will meet next week, according to a joint statement.',
  url: 'https://www.bbc.co.uk/news/articles/abc123',
  canonical_url: 'https://www.bbc.co.uk/news/articles/abc123',
  author: 'BBC News',
  category: 'World',
  language: 'en',
  tags: [],
  thumbnail_url: null,
  published_at: new Date(Date.now() - 3600 * 1000).toISOString(),
  collected_at: new Date().toISOString(),
  source: { id: 1, name: 'BBC News', slug: 'bbc-news', country: 'United Kingdom', region: 'global', website_url: 'https://www.bbc.co.uk' },
  duplicate_of_id: null,
  is_duplicate: false,
};

const event = {
  id: 5,
  title: 'Anti-drone zones declared at UK defence sites',
  description: 'Restrictions follow reported drone sightings near military bases.',
  category: 'Conflict & Security',
  first_reported_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  last_updated_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  article_count: 2,
  publisher_count: 2,
};

describe('SearchBar', () => {
  it('submits a trimmed query and ignores empty input', () => {
    const onSubmit = vi.fn();
    render(<SearchBar onSubmit={onSubmit} />);
    const input = screen.getByRole('searchbox', { name: /search news/i });
    const submit = screen.getByRole('button', { name: /search/i });
    expect(submit).toBeDisabled();

    fireEvent.change(input, { target: { value: '   ' } });
    expect(submit).toBeDisabled();

    fireEvent.change(input, { target: { value: '  india china talks  ' } });
    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledWith('india china talks');
  });

  it('submits an example query when a suggestion chip is clicked', () => {
    const onSubmit = vi.fn();
    render(<SearchBar onSubmit={onSubmit} showExamples />);
    fireEvent.click(screen.getByRole('button', { name: EXAMPLE_QUERIES[0] }));
    expect(onSubmit).toHaveBeenCalledWith(EXAMPLE_QUERIES[0]);
  });
});

describe('Pagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination page={1} pages={1} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('reports page changes and disables unavailable directions', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Pagination page={1} pages={3} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onChange).toHaveBeenLastCalledWith(2);

    rerender(<Pagination page={3} pages={3} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Page 3' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('collapses large page ranges with ellipses', () => {
    render(<Pagination page={10} pages={20} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Page 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 10' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 20' })).toBeInTheDocument();
    expect(screen.getAllByText('…').length).toBeGreaterThan(0);
  });
});

describe('ArticleCard', () => {
  it('links to the original publisher in a new tab with safe rel attributes', () => {
    renderWithProviders(<ArticleCard article={article} />);
    const titleLink = screen.getByRole('link', { name: article.title });
    expect(titleLink).toHaveAttribute('href', article.url);
    expect(titleLink).toHaveAttribute('target', '_blank');
    expect(titleLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('BBC News')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /read at bbc\.co\.uk/i })).toHaveAttribute('href', article.url);
  });

  it('shows search score breakdowns and matched terms when requested', () => {
    renderWithProviders(
      <ArticleCard
        article={{ ...article, relevance_score: 0.8, keyword_score: 0.7, semantic_score: 0.6, matched_terms: ['india', 'china'] }}
        showScores
      />,
    );
    expect(screen.getByText(/Relevance 80%/)).toBeInTheDocument();
    expect(screen.getByText(/Matched:/)).toHaveTextContent('Matched: india, china');
    expect(screen.getByText('Keyword')).toBeInTheDocument();
    expect(screen.getByText('Semantic')).toBeInTheDocument();
  });

  it('shows a capped preview and word count when public article text was extracted', () => {
    renderWithProviders(
      <ArticleCard
        article={{
          ...article,
          has_extracted_content: true,
          content_status: 'extracted',
          content_word_count: 640,
          content_excerpt: 'The finance ministry said the new data protection rules would take effect next April.',
        }}
      />,
    );
    expect(screen.getByText('From the article page')).toBeInTheDocument();
    expect(screen.getByText(/640 words extracted/)).toBeInTheDocument();
    expect(screen.getByText(/finance ministry said the new data protection rules/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ai brief/i })).toHaveAttribute(
      'title',
      'Generate an AI brief from the headline and publicly extracted article text',
    );
  });

  it('labels publisher-supplied RSS bodies as feed content rather than page extraction', () => {
    renderWithProviders(
      <ArticleCard
        article={{
          ...article,
          has_extracted_content: true,
          content_status: 'feed_content',
          content_word_count: 640,
          content_excerpt: 'The finance ministry said the new data protection rules would take effect next April.',
        }}
      />,
    );
    expect(screen.getByText("From publisher's RSS feed")).toBeInTheDocument();
    expect(screen.getByText(/640 words in feed body/)).toBeInTheDocument();
    expect(screen.queryByText('From the article page')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ai brief/i })).toHaveAttribute(
      'title',
      'Generate an AI brief from the headline and publisher-provided RSS article text',
    );
  });

  it('does not show the extracted preview when no public text is available', () => {
    renderWithProviders(<ArticleCard article={article} />);
    expect(screen.queryByText('From the article page')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ai brief/i })).toHaveAttribute(
      'title',
      "Generate an AI brief from this article's headline and publisher summary",
    );
  });

  it('opens the AI brief for the article and flags near-duplicates', () => {
    const onOpenBrief = vi.fn();
    renderWithProviders(<ArticleCard article={{ ...article, is_duplicate: true }} onOpenBrief={onOpenBrief} />);
    fireEvent.click(screen.getByRole('button', { name: /ai brief/i }));
    expect(onOpenBrief).toHaveBeenCalledWith(expect.objectContaining({ id: 42 }));
    expect(screen.getByText(/Near-duplicate of an earlier report/i)).toBeInTheDocument();
  });
});

describe('EventCard', () => {
  it('renders cluster stats and links to the event and comparison views', () => {
    renderWithProviders(<EventCard event={event} />);
    expect(screen.getByText(event.title)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: event.title })).toHaveAttribute('href', '/events/5');
    expect(screen.getByRole('link', { name: /open event cluster/i })).toHaveAttribute('href', '/events/5');
    expect(screen.getByRole('link', { name: /compare coverage/i })).toHaveAttribute('href', '/comparison/5');
    expect(screen.getByText('Conflict & Security')).toBeInTheDocument();
  });

  it('hides the compare shortcut when showCompare is false', () => {
    renderWithProviders(<EventCard event={event} showCompare={false} />);
    expect(screen.queryByRole('link', { name: /compare coverage/i })).not.toBeInTheDocument();
  });
});

describe('ErrorState and EmptyState', () => {
  it('shows the error message and invokes retry', () => {
    const onRetry = vi.fn();
    render(<ErrorState error={new ApiError('Service waking up', 0, 'NETWORK_ERROR')} onRetry={onRetry} title="Could not load" />);
    expect(screen.getByText('Could not load')).toBeInTheDocument();
    expect(screen.getByText('Service waking up')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders an empty state with optional action', () => {
    render(<EmptyState title="Nothing here" description="Try again later" action={<button type="button">Reload</button>} />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });
});
