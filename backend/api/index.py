"""Vercel serverless entry point for the NewsScope AI FastAPI backend.

Vercel's Python runtime serves the ASGI ``app`` exported here. All FastAPI
routes (``/health``, ``/articles``, ``/analytics``, ``/feed/refresh`` ...) are
reachable at the project root because ``vercel.json`` rewrites every request
to this function.
"""
from __future__ import annotations

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from app.main import app  # noqa: E402

__all__ = ["app"]
