"""Bookmark endpoints (authenticated)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import Article, Bookmark, User
from app.schemas.schemas import ArticleOut, BookmarkCreate, BookmarkOut

router = APIRouter(prefix="/bookmarks", tags=["bookmarks"])


def _bookmark_out(bookmark: Bookmark) -> BookmarkOut:
    return BookmarkOut(
        id=bookmark.id,
        article_id=bookmark.article_id,
        created_at=bookmark.created_at,
        article=ArticleOut.model_validate(bookmark.article),
    )


@router.post("", response_model=BookmarkOut, status_code=status.HTTP_201_CREATED)
def create_bookmark(
    payload: BookmarkCreate,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BookmarkOut:
    article = db.scalar(
        select(Article).options(selectinload(Article.source)).where(Article.id == payload.article_id)
    )
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found.")
    existing = db.scalar(
        select(Bookmark)
        .options(selectinload(Bookmark.article).selectinload(Article.source))
        .where(Bookmark.user_id == user.id, Bookmark.article_id == article.id)
    )
    if existing:
        response.status_code = status.HTTP_200_OK
        return _bookmark_out(existing)
    bookmark = Bookmark(user_id=user.id, article_id=article.id)
    db.add(bookmark)
    db.commit()
    db.refresh(bookmark)
    bookmark = db.scalar(
        select(Bookmark)
        .options(selectinload(Bookmark.article).selectinload(Article.source))
        .where(Bookmark.id == bookmark.id)
    )
    return _bookmark_out(bookmark)


@router.get("", response_model=list[BookmarkOut])
def list_bookmarks(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> list[BookmarkOut]:
    rows = list(
        db.scalars(
            select(Bookmark)
            .options(selectinload(Bookmark.article).selectinload(Article.source))
            .where(Bookmark.user_id == user.id)
            .order_by(Bookmark.created_at.desc())
        )
    )
    return [_bookmark_out(b) for b in rows]


@router.delete("/{article_id}")
def delete_bookmark(
    article_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    bookmark = db.scalar(
        select(Bookmark).where(Bookmark.user_id == user.id, Bookmark.article_id == article_id)
    )
    if not bookmark:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bookmark not found.")
    db.delete(bookmark)
    db.commit()
    return {"detail": "Bookmark removed", "article_id": article_id}
