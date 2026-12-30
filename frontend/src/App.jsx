import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Globe2, Landmark } from 'lucide-react';
import Layout from './components/Layout.jsx';
import { RefreshProvider } from './context/RefreshContext.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import ExplorePage from './pages/ExplorePage.jsx';
import NewsFeedPage from './pages/NewsFeedPage.jsx';
import EventClustersPage from './pages/EventClustersPage.jsx';
import EventDetailPage from './pages/EventDetailPage.jsx';
import CoverageComparisonPage from './pages/CoverageComparisonPage.jsx';
import AIAnalysisPage from './pages/AIAnalysisPage.jsx';
import AIAssistedNewsPage from './pages/AIAssistedNewsPage.jsx';
import TrendingPage from './pages/TrendingPage.jsx';
import BookmarksPage from './pages/BookmarksPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <RefreshProvider>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<OverviewPage />} />
          <Route path="explore" element={<ExplorePage />} />
          <Route
            path="global"
            element={
              <NewsFeedPage
                key="global"
                region="global"
                eyebrow="Global News"
                icon={Globe2}
                title="World coverage from international newsrooms"
                description="Browse headlines collected from the international publishers NewsScope AI tracks via their public RSS feeds. Filter by category, publisher, keyword or recency, and open any headline at the original publisher."
              />
            }
          />
          <Route
            path="india"
            element={
              <NewsFeedPage
                key="india"
                region="india"
                eyebrow="Indian News"
                icon={Landmark}
                title="India coverage from Indian newsrooms"
                description="Headlines from India Today, NDTV, The Hindu, Times of India, Hindustan Times, The Economic Times, LiveMint and Livefist Defence — including election and state-level politics coverage from LiveMint Elections & Politics and The Hindu's elections and state feeds. Filter by category, publisher, keyword or recency, and open any headline at the original publisher."
              />
            }
          />
          <Route path="events" element={<EventClustersPage />} />
          <Route path="events/:eventId" element={<EventDetailPage />} />
          <Route path="comparison" element={<CoverageComparisonPage />} />
          <Route path="comparison/:eventId" element={<CoverageComparisonPage />} />
          <Route path="ai-analysis" element={<AIAnalysisPage />} />
          <Route path="ai-news" element={<AIAssistedNewsPage />} />
          <Route path="trending" element={<TrendingPage />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </RefreshProvider>
  );
}
