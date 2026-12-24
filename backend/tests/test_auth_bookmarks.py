"""Authentication and bookmark endpoint tests."""
from sqlalchemy import select

from app.models.models import User
from tests.conftest import make_article


def _register(client, email="reader@example.com", password="StrongPass123!"):
    return client.post("/auth/register", json={"email": email, "password": password})


def test_register_login_and_me(client, db):
    r = _register(client)
    assert r.status_code == 201
    data = r.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "reader@example.com"
    token = data["access_token"]

    duplicate = _register(client)
    assert duplicate.status_code == 409

    bad = client.post("/auth/login", json={"email": "reader@example.com", "password": "wrong-password"})
    assert bad.status_code == 401
    good = client.post("/auth/login", json={"email": "READER@example.com", "password": "StrongPass123!"})
    assert good.status_code == 200 and good.json()["access_token"]

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "reader@example.com"
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer invalid.token.value"}).status_code == 401

    user = db.scalar(select(User).where(User.email == "reader@example.com"))
    assert user is not None
    assert user.password_hash != "StrongPass123!"
    assert user.password_hash.startswith("pbkdf2_sha256$")

    short = client.post("/auth/register", json={"email": "x@example.com", "password": "short"})
    assert short.status_code == 422
    invalid_email = client.post("/auth/register", json={"email": "not-an-email", "password": "StrongPass123!"})
    assert invalid_email.status_code == 422


def test_bookmark_lifecycle_and_isolation(client, db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    article = make_article(
        db, bbc, "Parliament passes new data protection bill",
        "Lawmakers approved the data protection legislation after a long debate.",
    )
    token_a = _register(client, "a@example.com").json()["access_token"]
    token_b = _register(client, "b@example.com").json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    assert client.get("/bookmarks").status_code == 401
    assert client.post("/bookmarks", json={"article_id": article.id}).status_code == 401

    assert client.post("/bookmarks", json={"article_id": 999999}, headers=headers_a).status_code == 404
    assert client.post("/bookmarks", json={"article_id": 0}, headers=headers_a).status_code == 422

    created = client.post("/bookmarks", json={"article_id": article.id}, headers=headers_a)
    assert created.status_code == 201
    body = created.json()
    assert body["article_id"] == article.id
    assert body["article"]["title"].startswith("Parliament")
    bookmark_id = body["id"]

    duplicate = client.post("/bookmarks", json={"article_id": article.id}, headers=headers_a)
    assert duplicate.status_code == 200
    assert duplicate.json()["id"] == bookmark_id

    listed = client.get("/bookmarks", headers=headers_a)
    assert listed.status_code == 200 and len(listed.json()) == 1
    assert listed.json()[0]["article"]["source"]["name"] == "BBC News"

    # Second user sees nothing
    assert client.get("/bookmarks", headers=headers_b).json() == []

    deleted = client.delete(f"/bookmarks/{article.id}", headers=headers_a)
    assert deleted.status_code == 200
    assert client.get("/bookmarks", headers=headers_a).json() == []
    assert client.delete(f"/bookmarks/{article.id}", headers=headers_a).status_code == 404
