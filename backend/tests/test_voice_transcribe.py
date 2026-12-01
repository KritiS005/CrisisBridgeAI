import os
import sys
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.app.config import settings
from backend.app.database import Base, get_db
from backend.app.main import app
from backend.app.models.user import User
from backend.app.routers import assistance as assistance_router
from backend.app.services.auth_service import create_access_token, get_password_hash


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    assistance_router._TRANSCRIBE_RATE_BUCKETS.clear()

    db = TestingSessionLocal()
    cit = User(
        email="voice_cit@example.com",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Voice Citizen",
        role="citizen",
    )
    auth = User(
        email="voice_auth@crisisbridge.gov",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Voice Authority",
        role="authority",
    )
    db.add_all([cit, auth])
    db.commit()
    db.refresh(cit)
    db.refresh(auth)

    cit_token = create_access_token({"sub": str(cit.id), "role": cit.role})
    auth_token = create_access_token({"sub": str(auth.id), "role": auth.role})
    db.close()

    with TestClient(app) as c:
        c.cit_headers = {"Authorization": f"Bearer {cit_token}"}
        c.auth_headers = {"Authorization": f"Bearer {auth_token}"}
        yield c

    app.dependency_overrides.clear()
    assistance_router._TRANSCRIBE_RATE_BUCKETS.clear()


def test_transcribe_rbac_citizen_only(client):
    files = {"file": ("clip.webm", b"0" * 300, "audio/webm")}
    r_anon = client.post("/api/v1/assistance/transcribe", files=files)
    assert r_anon.status_code == 401

    r_auth = client.post("/api/v1/assistance/transcribe", files=files, headers=client.auth_headers)
    assert r_auth.status_code == 403


def test_transcribe_validation_type_size_and_silence(client, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")

    bad_type = client.post(
        "/api/v1/assistance/transcribe",
        files={"file": ("note.txt", b"hello" * 50, "text/plain")},
        headers=client.cit_headers,
    )
    assert bad_type.status_code == 400

    too_big = client.post(
        "/api/v1/assistance/transcribe",
        files={"file": ("huge.webm", b"0" * (10 * 1024 * 1024 + 1), "audio/webm")},
        headers=client.cit_headers,
    )
    assert too_big.status_code == 413

    silent = client.post(
        "/api/v1/assistance/transcribe",
        files={"file": ("tiny.webm", b"0" * 20, "audio/webm")},
        headers=client.cit_headers,
    )
    assert silent.status_code == 200
    assert silent.json()["success"] is False

    no_key = client.post(
        "/api/v1/assistance/transcribe",
        files={"file": ("clip.webm", b"0" * 300, "audio/webm")},
        headers=client.cit_headers,
    )
    assert no_key.status_code == 200
    assert no_key.json()["success"] is False
    assert "GEMINI_API_KEY" in no_key.json()["error"]


def test_transcribe_mocked_gemini_uses_configured_model_and_preserves_scripts(client, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-key")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")

    captured_urls = []

    async def fake_post(self, url, json=None, **kwargs):
        captured_urls.append(url)
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "candidates": [
                {"content": {"parts": [{"text": "हमारे घर में पानी भर गया है please send help"}]}}
            ]
        }
        return resp

    with patch("httpx.AsyncClient.post", new=fake_post):
        res = client.post(
            "/api/v1/assistance/transcribe",
            files={"file": ("mixed.webm", b"audio-bytes" * 40, "audio/webm")},
            headers=client.cit_headers,
        )

    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert body["transcript"] == "हमारे घर में पानी भर गया है please send help"
    assert body["detected_language"] == "mixed"
    assert "gemini-2.5-flash" in captured_urls[0]


def test_transcribe_rate_limit(client, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    files = {"file": ("clip.webm", b"0" * 20, "audio/webm")}
    for _ in range(10):
        r = client.post("/api/v1/assistance/transcribe", files=files, headers=client.cit_headers)
        assert r.status_code == 200
    r_limited = client.post("/api/v1/assistance/transcribe", files=files, headers=client.cit_headers)
    assert r_limited.status_code == 429
