"""Tests for live global news search helpers and entity-focused ranking."""
from app.services.live_search import _matches_query_meaningfully, _unwrap_bing_url
from app.services.search import search_articles
from tests.conftest import make_article


def test_unwrap_bing_news_redirect_url():
    raw = (
        "http://www.bing.com/news/apiclick.aspx?ref=FexRss&aid=&tid=abc"
        "&url=https%3A%2F%2Findianexpress.com%2Farticle%2Fsports%2Fcricket%2Fharry-brook-123%2F"
    )
    url, is_direct = _unwrap_bing_url(raw)
    assert is_direct is True
    assert url == "https://indianexpress.com/article/sports/cricket/harry-brook-123/"

    direct, is_direct2 = _unwrap_bing_url("https://www.theguardian.com/sport/harry-brook")
    assert is_direct2 is True
    assert direct == "https://www.theguardian.com/sport/harry-brook"


def test_matches_query_meaningfully_filters_partial_name_noise():
    assert _matches_query_meaningfully(
        "harry brook",
        "Harry Brook slams century in Test match",
        "England batter shines in Johannesburg.",
    )
    assert not _matches_query_meaningfully(
        "harry brook",
        "Harry Potter TV show review: fans react",
        "Magic returns in the new HBO series.",
    )


def test_entity_search_ranks_harry_brook_above_harry_potter(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    guardian = next(s for s in seeded_sources if s.slug == "the-guardian")
    brook = make_article(
        db,
        guardian,
        "ECB criticised over block on Harry Brook Pakistan Super League move",
        "England batter Harry Brook was denied clearance to join Multan Sultans.",
        category="Sports",
    )
    potter = make_article(
        db,
        bbc,
        "Harry Potter fans and critics give verdicts on new TV show",
        "Viewers react to the casting of the new fantasy series.",
        category="Entertainment",
    )
    resp = search_articles(db, "harry brook", mode="hybrid", threshold=0.05)
    ids = [r.id for r in resp.results]
    assert brook.id in ids
    assert resp.results[0].id == brook.id
    if potter.id in ids:
        assert resp.results[0].relevance_score > next(
            r.relevance_score for r in resp.results if r.id == potter.id
        )
