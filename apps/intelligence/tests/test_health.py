from __future__ import annotations

from fastapi.testclient import TestClient
from app.main import app


def test_health() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "aspras-intelligence"
    assert payload["model_loaded"] is False


def test_ready_reports_not_ready_before_model_loads() -> None:
    response = TestClient(app).get("/ready")
    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "not_ready"
    assert payload["modelLoaded"] is False


def test_docs_available() -> None:
    response = TestClient(app).get("/docs")
    assert response.status_code == 200
