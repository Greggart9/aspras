from fastapi.testclient import TestClient
from app.main import app


def test_health():
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "aspras-intelligence"
    assert payload["model_loaded"] is False


def test_docs_available():
    response = TestClient(app).get("/docs")
    assert response.status_code == 200
