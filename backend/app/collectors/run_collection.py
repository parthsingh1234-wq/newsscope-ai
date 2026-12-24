"""CLI entry point for collection: python -m app.collectors.run_collection [--slugs a,b]"""
from __future__ import annotations

import argparse
import json
import sys

from app.core.logging import configure_logging
from app.database.seed import seed_sources
from app.database.session import SessionLocal, init_db
from app.collectors.service import collect_all


def main() -> int:
    parser = argparse.ArgumentParser(description="Run a NewsScope AI collection cycle")
    parser.add_argument("--slugs", help="Comma-separated source slugs to collect (default: all enabled)")
    args = parser.parse_args()
    configure_logging()
    init_db()
    session = SessionLocal()
    try:
        seed_sources(session)
        slugs = [s.strip() for s in args.slugs.split(",") if s.strip()] if args.slugs else None
        result = collect_all(session, source_slugs=slugs)
        print(json.dumps(result, indent=2, default=str))
        return 0
    finally:
        session.close()


if __name__ == "__main__":
    sys.exit(main())
