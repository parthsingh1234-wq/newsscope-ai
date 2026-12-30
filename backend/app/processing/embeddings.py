"""Sentence embeddings with cached model loading and a lightweight fallback.

Modes:
- ``sentence_transformers``: loads ``all-MiniLM-L6-v2`` once (cached) and encodes
  in batches with normalized 384-d vectors. Requires ``requirements-ai.txt``.
- ``lightweight`` (default): stateless scikit-learn hashing vectorizer with
  domain synonym expansion. No model download, low memory, suitable for Render's
  free tier. If the transformer model is unavailable at runtime, the service
  falls back to this mode automatically.
"""
from __future__ import annotations

import logging
import re
import threading
from functools import lru_cache

import numpy as np

from app.core.config import get_settings
from app.processing.text import STOPWORDS, clean_summary, strip_html

logger = logging.getLogger(__name__)


def article_embedding_text(article: object, max_content_chars: int = 2400) -> str:
    """Representation used for semantic search and clustering.

    Combines the headline and publisher summary with publicly extracted article
    text when it adds meaningful content. The body is capped so one long page
    cannot drown out the headline while still making body-only topics searchable.
    """
    title = strip_html(getattr(article, "title", "") or "")
    summary = clean_summary(getattr(article, "summary", "") or "", max_chars=500)
    content = clean_summary(getattr(article, "content", "") or "", max_chars=max_content_chars)
    parts = [title] if title else []
    if summary:
        parts.append(summary)
    if content and len(content) > max(len(summary) + 60, 240):
        parts.append(content)
    return ". ".join(parts) or "empty"

# Small domain lexicon to give the hashing fallback some cross-vocabulary signal.
_SYNONYM_GROUPS = [
    ("war", "conflict", "military", "armed", "combat", "invasion", "offensive", "troops"),
    ("attack", "strike", "bombing", "blast", "explosion", "airstrike", "shelling"),
    ("election", "vote", "voting", "polls", "ballot", "campaign"),
    ("economy", "economic", "finance", "financial", "market", "markets", "trade", "gdp", "inflation"),
    ("ai", "artificial", "intelligence", "machine", "learning", "chatgpt", "openai", "algorithm"),
    ("climate", "environment", "environmental", "warming", "emissions", "carbon", "pollution"),
    ("health", "medical", "medicine", "hospital", "disease", "virus", "vaccine", "patients"),
    ("cricket", "ipl", "wicket", "batting", "bowling", "odi", "t20"),
    ("football", "soccer", "fifa", "goal", "league", "premier"),
    ("space", "isro", "nasa", "satellite", "rocket", "orbit", "moon", "mars", "launch"),
    ("crisis", "emergency", "disaster", "tragedy", "catastrophe"),
    ("talks", "negotiations", "diplomacy", "diplomatic", "summit", "meeting"),
    ("border", "boundary", "frontier", "territory", "territorial"),
    ("killed", "dead", "deaths", "died", "fatalities", "casualties"),
    ("injured", "wounded", "hurt", "casualties"),
    ("government", "administration", "authorities", "officials", "regime"),
    ("leader", "president", "prime", "minister", "premier", "chief"),
    ("ban", "banned", "restriction", "restrictions", "prohibited"),
    ("court", "judge", "judicial", "verdict", "ruling", "trial"),
    ("police", "investigation", "probe", "arrest", "arrested", "custody"),
    ("storm", "cyclone", "hurricane", "typhoon", "flood", "floods", "rainfall"),
    ("quake", "earthquake", "tremor", "seismic"),
]

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _expand_text(text: str) -> str:
    all_tokens = _TOKEN_RE.findall((text or "").lower())
    tokens = [t for t in all_tokens if len(t) > 1 and t not in STOPWORDS]
    if not tokens:
        tokens = [t for t in all_tokens if len(t) > 1]
    if not tokens:
        return ""
    token_set = set(tokens)
    extra: list[str] = []
    for group in _SYNONYM_GROUPS:
        if token_set.intersection(group):
            extras = [w for w in group if w not in token_set]
            extra.append(" ".join(extras * 2))
    return " ".join(tokens) + (" " + " ".join(extra) if extra else "")


def cosine_similarity(a: list[float] | np.ndarray, b: list[float] | np.ndarray) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    if va.size == 0 or vb.size == 0 or va.shape != vb.shape:
        return 0.0
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0.0:
        return 0.0
    return float(np.dot(va, vb) / denom)


def cosine_similarity_matrix(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    if a.size == 0 or b.size == 0:
        return np.zeros((a.shape[0], b.shape[0]), dtype=np.float32)
    a_norm = a / np.clip(np.linalg.norm(a, axis=1, keepdims=True), 1e-12, None)
    b_norm = b / np.clip(np.linalg.norm(b, axis=1, keepdims=True), 1e-12, None)
    return a_norm @ b_norm.T


class EmbeddingService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.dimensions = self.settings.embedding_dimensions
        self.requested_mode = self.settings.embedding_mode
        self.backend = "lightweight_hashing"
        self.model_name: str | None = None
        self._model = None
        self._vectorizer = None
        self._lock = threading.Lock()
        self._initialized = False
        self._load_error: str | None = None

    def _ensure_initialized(self) -> None:
        if self._initialized:
            return
        with self._lock:
            if self._initialized:
                return
            self._init_vectorizer()
            if self.requested_mode in {"sentence_transformers", "transformer", "full"}:
                self._try_load_transformer()
            self._initialized = True

    def _init_vectorizer(self) -> None:
        from sklearn.feature_extraction.text import HashingVectorizer

        self._vectorizer = HashingVectorizer(
            n_features=self.dimensions,
            alternate_sign=False,
            norm="l2",
            analyzer="word",
            ngram_range=(1, 2),
            lowercase=True,
            token_pattern=r"(?u)\b[a-z0-9]{2,}\b",
            binary=False,
        )

    def _try_load_transformer(self) -> None:
        try:
            from sentence_transformers import SentenceTransformer

            logger.info("Loading sentence-transformers model %s", self.settings.embedding_model)
            self._model = SentenceTransformer(self.settings.embedding_model, device="cpu")
            probe = self._model.encode(["probe"], normalize_embeddings=True, show_progress_bar=False)
            self.dimensions = int(probe.shape[1])
            self.backend = "sentence_transformers"
            self.model_name = self.settings.embedding_model
        except Exception as exc:  # graceful fallback keeps free tier functional
            self._load_error = f"{type(exc).__name__}: {exc}"
            logger.warning(
                "sentence-transformers unavailable (%s); using lightweight hashing fallback",
                self._load_error,
            )
            self._model = None
            self.backend = "lightweight_hashing"
            self.model_name = None

    def embed_text(self, text: str) -> list[float]:
        return self.embed_texts([text])[0]

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        self._ensure_initialized()
        if not texts:
            return []
        clean = [(t or "").strip() or "empty" for t in texts]
        if self._model is not None:
            try:
                vectors = self._model.encode(
                    clean,
                    batch_size=32,
                    normalize_embeddings=True,
                    show_progress_bar=False,
                )
                return [np.asarray(v, dtype=np.float32).tolist() for v in vectors]
            except Exception:
                logger.exception("Transformer inference failed; falling back to hashing for this batch")
                self._model = None
                self.backend = "lightweight_hashing"
                self.model_name = None
        expanded = [_expand_text(t) for t in clean]
        matrix = self._vectorizer.transform(expanded)
        return [row.astype(np.float32).tolist() for row in matrix.toarray()]

    def info(self) -> dict[str, object]:
        self._ensure_initialized()
        return {
            "requested_mode": self.requested_mode,
            "active_backend": self.backend,
            "model": self.model_name or f"hashing-vectorizer-{self.dimensions}",
            "dimensions": self.dimensions,
            "fallback_active": self.backend == "lightweight_hashing",
            "load_error": self._load_error,
        }


@lru_cache(maxsize=1)
def get_embedding_service() -> EmbeddingService:
    return EmbeddingService()


def reset_embedding_service() -> None:
    get_embedding_service.cache_clear()
