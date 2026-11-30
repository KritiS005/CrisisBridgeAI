import json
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
from backend.app.models.audit_log import AuditLog
from backend.app.models.user import User
from backend.app.services.auth_service import create_access_token, get_password_hash
from backend.app.services.comprehension_service import reset_comprehension_rate_limits


@pytest.fixture()
def brief_client(monkeypatch):
    monkeypatch.setattr(settings, "EMBEDDING_FORCE_DETERMINISTIC", True)
    reset_comprehension_rate_limits()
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

    db = TestingSessionLocal()
    citizen = User(
        email="cit_brief@example.com",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Cit Brief",
        role="citizen",
        location_name="Danapur",
        latitude=25.63,
        longitude=85.04,
    )
    authority = User(
        email="auth_brief@ndrf.gov",
        hashed_password=get_password_hash("Pass123!"),
        full_name="Auth Brief",
        role="authority",
    )
    db.add_all([citizen, authority])
    db.commit()
    db.refresh(citizen)
    db.refresh(authority)

    tokens = {
        "citizen": create_access_token({"sub": str(citizen.id), "role": citizen.role}),
        "authority": create_access_token({"sub": str(authority.id), "role": authority.role}),
    }

    with TestClient(app) as client:
        yield client, db, tokens

    db.close()
    app.dependency_overrides.clear()


def test_situation_brief_rbac_fallback_drill_and_audit(brief_client, monkeypatch):
    client, db, tokens = brief_client
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "")

    assert client.get("/api/v1/ai/situation-brief", headers={"Authorization": f"Bearer {tokens['citizen']}"}).status_code == 403

    # Create 1 real intake and 1 drill intake
    client.post(
        "/api/v1/reports/intake",
        json={"text": "Need water in Danapur", "language": "en", "is_drill": False},
        headers={"Authorization": f"Bearer {tokens['citizen']}"},
    )
    client.post(
        "/api/v1/reports/intake",
        json={"text": "DRILL: trapped in Danapur", "language": "en", "is_drill": True},
        headers={"Authorization": f"Bearer {tokens['citizen']}"},
    )

    r_real = client.get("/api/v1/ai/situation-brief", headers={"Authorization": f"Bearer {tokens['authority']}"})
    assert r_real.status_code == 200
    d_real = r_real.json()
    assert d_real["ai_label"] == "AI-generated, review required"
    assert d_real["is_fallback"] is True
    assert d_real["metrics"]["triage_total_cases"] == 1
    assert d_real["metrics"]["triage_life_safety_open"] == 0

    r_drill = client.get("/api/v1/ai/situation-brief?include_drill=true", headers={"Authorization": f"Bearer {tokens['authority']}"})
    assert r_drill.status_code == 200
    d_drill = r_drill.json()
    assert d_drill["metrics"]["triage_total_cases"] == 2
    assert d_drill["metrics"]["triage_life_safety_open"] == 1

    entry = db.query(AuditLog).filter(AuditLog.event_type == "AI_SITUATION_BRIEF_GENERATED").first()
    assert entry is not None
    assert json.loads(entry.details_json)["actor"]["email"] == "auth_brief@ndrf.gov"


def test_situation_brief_rejects_invented_numbers_and_falls_back(brief_client, monkeypatch):
    client, _db, tokens = brief_client
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "fake-gemini")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "")

    bad_resp = MagicMock()
    bad_resp.status_code = 200
    bad_resp.json.return_value = {
        "candidates": [{"content": {"parts": [{"text": "There are 99999 casualties across 42 collapsed bridges."}]}}]
    }
    with patch("httpx.AsyncClient.post", AsyncMock(return_value=bad_resp)):
        resp = client.get("/api/v1/ai/situation-brief", headers={"Authorization": f"Bearer {tokens['authority']}"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_fallback"] is True
    assert "99999" not in data["narrative"]
