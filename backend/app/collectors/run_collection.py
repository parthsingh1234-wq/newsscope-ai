"""CLI entry point for collection and public article-text backfill.

Examples:
    python -m app.collectors.run_collection
    python -m app.collectors.run_collection --slugs bbc-news,cnn
    python -m app.collectors.run_collection --enrich-only --enrich-limit 200
"""
from __future__ import annotations

import argparse
import json
import sys

from app.collectors.content import build_content_extractor, enrich_articles
from app.collectors.service import collect_all, reembed_articles, reprocess_articles
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.database.seed import seed_sources
from app.database.session import SessionLocal, init_db


def main() -> int:
    settings = get_settings()
    parser = argparse.ArgumentParser(description="Run a NewsScope AI collection cycle")
    parser.add_argument("--slugs", help="Comma-separated source slugs to collect (default: all enabled)")
    parser.add_argument(
        "--enrich-only",
        action="store_true",
        help="Skip feed collection and only fetch public article pages / re-embed",
    )
    parser.add_argument(
        "--enrich-limited",
        action="store_true",
        help="Only perform the public-page extraction step (no embeddings, duplicates or clustering)",
    )
    parser.add_argument("--enrich-limit", type=int, default=None, help="Max pages to attempt in this backfill")
    parser.add_argument(
        "--enrich-max-age-hours",
        type=int,
        default=None,
        help="Only backfill articles published within this window (0 = no age limit for --enrich-only)",
    )
    parser.add_argument("--force-enrich", action="store_true", help="Retry pages that failed before cooldown")
    args = parser.parse_args()
    configure_logging()
    init_db()
    session = SessionLocal()
    try:
        seed_sources(session)
        slugs = [s.strip() for s in args.slugs.split(",") if s.strip()] if args.slugs else None
        if args.enrich_only or args.enrich_limited:
            limit = args.enrich_limit if args.enrich_limit is not None else settings.content_max_articles_per_run
            max_age = (
                args.enrich_max_age_hours
                if args.enrich_max_age_hours is not None
                else settings.content_max_age_hours
            )
            extractor = build_content_extractor(settings)
            extraction = enrich_articles(
                session,
                source_slugs=slugs,
                limit=limit,
                max_age_hours=max_age,
                force=args.force_enrich,
                extractor=extractor,
            )
            extracted_ids = extraction.pop("extracted_article_ids", [])
            result = {"content_enrichment": extraction}
            if args.enrich_only and not args.enrich_limited:
                if extracted_ids:
                    result["articles_reembedded"] = reembed_articles(session, extracted_ids)
                result["reprocess"] = reprocess_articles(
                    session,
                    recompute_embeddings=False,
                    detect_duplicates=True,
                    rebuild_events=True,
                    enrich_content=False,
                )
            print(json.dumps(result, indent=2, default=str))
            return 0

        result = collect_all(session, source_slugs=slugs)
        print(json.dumps(result, indent=2, default=str))
        return 0
    finally:
        session.close()


if __name__ == "__main__":
    sys.exit(main())
