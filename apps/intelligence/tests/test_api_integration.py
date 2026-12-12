from __future__ import annotations

import hashlib
import math
from typing import Sequence

from fastapi.testclient import TestClient
import numpy as np

from app.core.config import Settings
from app.core.model_manager import ModelMetadata
from app.main import create_app
from app.utils.errors import IntelligenceError


class _FakeTokenizer:
    def num_special_tokens_to_add(self, pair: bool = False) -> int:
        return 2

    def encode(self, text: str, add_special_tokens: bool = False) -> list[int]:
        return [idx + 1 for idx, _ in enumerate(text.split())]

    def decode(self, token_ids: list[int], skip_special_tokens: bool = True) -> str:
        return " ".join(f"tok{i}" for i in token_ids)


class _StubModelManager:
    def __init__(self, *, ready: bool = True, dim: int = 8) -> None:
        self._ready = ready
        self._dim = dim
        self.last_error = None if ready else "MODEL_NOT_LOADED"
        self._metadata = (
            ModelMetadata(
                id="sentence-transformers/all-MiniLM-L6-v2",
                revision="stub-rev-0001",
                dimension=dim,
                max_seq_length=64,
                normalized=True,
                preprocessing_version="v1",
                representation_version="v1",
                device="cpu",
                package_versions={"sentence-transformers": "5.1.2"},
            )
            if ready
            else None
        )
        self._tokenizer = _FakeTokenizer()

    @property
    def is_loaded(self) -> bool:
        return self._ready and self._metadata is not None

    @property
    def metadata(self) -> ModelMetadata | None:
        return self._metadata

    def ensure_loaded(self) -> ModelMetadata:
        if not self._ready or self._metadata is None:
            raise IntelligenceError(503, "MODEL_NOT_READY", "Model is not loaded.")
        return self._metadata

    def get_tokenizer(self) -> _FakeTokenizer:
        self.ensure_loaded()
        return self._tokenizer

    def encode_texts(self, texts: Sequence[str], *, batch_size: int | None = None) -> np.ndarray:
        self.ensure_loaded()
        rows = []
        for text in texts:
            digest = hashlib.sha256(text.encode("utf-8")).digest()
            raw = np.array([((digest[i] / 255.0) - 0.5) + 0.1 for i in range(self._dim)], dtype=np.float32)
            raw /= np.linalg.norm(raw)
            rows.append(raw)
        return np.stack(rows, axis=0)

    def shutdown(self) -> None:
        pass


def _test_settings() -> Settings:
    return Settings(
        app_env="test",
        host="127.0.0.1",
        port=8000,
        model_id="sentence-transformers/all-MiniLM-L6-v2",
        model_revision="stub-rev-0001",
        device="cpu",
        embedding_dimension=8,
        batch_size=4,
        max_batch_items=4,
        max_text_chars=2000,
        max_chunks_per_document=8,
        chunk_tokens=40,
        chunk_overlap=8,
        max_request_bytes=65536,
        max_concurrent_inferences=2,
        local_files_only=True,
        eager_load_model=False,
        internal_secret="test-internal-secret-value-1234",
    )


def test_internal_endpoints_require_valid_secret() -> None:
    app = create_app(custom_settings=_test_settings(), custom_model_manager=_StubModelManager())  # type: ignore[arg-type]
    client = TestClient(app)

    assert client.get("/internal/v1/model/info").status_code == 401
    assert client.get("/internal/v1/model/info", headers={"X-Internal-Secret": "wrong"}).status_code == 401
    res = client.get("/internal/v1/model/info", headers={"X-Internal-Secret": "test-internal-secret-value-1234"})
    assert res.status_code == 200
    assert res.json()["revision"] == "stub-rev-0001"


def test_request_body_limit_applies_to_streamed_bodies() -> None:
    settings = _test_settings()
    app = create_app(custom_settings=settings, custom_model_manager=_StubModelManager())  # type: ignore[arg-type]
    client = TestClient(app)
    chunk = b" " * (settings.max_request_bytes // 2)
    response = client.post(
        "/internal/v1/embeddings",
        content=iter([chunk, chunk, b" "]),
        headers={"X-Internal-Secret": settings.internal_secret, "Content-Type": "application/json"},
    )
    assert "content-length" not in response.request.headers
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "INPUT_TOO_LARGE"


def test_embeddings_similarity_and_aggregation_endpoints() -> None:
    app = create_app(custom_settings=_test_settings(), custom_model_manager=_StubModelManager())  # type: ignore[arg-type]
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-internal-secret-value-1234"}

    assert client.get("/ready").status_code == 200

    emb = client.post(
        "/internal/v1/embeddings",
        headers=headers,
        json={
            "requestId": "req-1",
            "items": [
                {"id": "a", "text": "Software Engineering and Security"},
                {"id": "b", "text": "Renewable Energy Microgrids"},
            ],
        },
    )
    assert emb.status_code == 200
    body = emb.json()
    assert body["model"]["dimension"] == 8
    assert [item["id"] for item in body["items"]] == ["a", "b"]
    vec_a = body["items"][0]["embedding"]
    vec_b = body["items"][1]["embedding"]
    assert len(vec_a) == 8

    # Duplicate ID rejected
    dup = client.post(
        "/internal/v1/embeddings",
        headers=headers,
        json={"items": [{"id": "same", "text": "One"}, {"id": "same", "text": "Two"}]},
    )
    assert dup.status_code == 400

    # Empty whitespace rejected
    empty = client.post(
        "/internal/v1/embeddings",
        headers=headers,
        json={"items": [{"id": "e1", "text": "   \n  "}]},
    )
    assert empty.status_code == 400
    assert empty.json()["error"]["code"] == "EMPTY_TEXT"

    # Similarity endpoint
    sim = client.post(
        "/internal/v1/similarity",
        headers=headers,
        json={"pairs": [{"id": "self", "vectorA": vec_a, "vectorB": vec_a}]},
    )
    assert sim.status_code == 200
    assert math.isclose(sim.json()["items"][0]["similarity"], 1.0, abs_tol=1e-5)

    # Aggregation endpoint + incompatible model revision rejection
    agg = client.post(
        "/internal/v1/embeddings/aggregate",
        headers=headers,
        json={
            "modelId": "sentence-transformers/all-MiniLM-L6-v2",
            "modelRevision": "stub-rev-0001",
            "vectors": [vec_a, vec_b],
            "weights": [0.7, 0.3],
        },
    )
    assert agg.status_code == 200
    assert agg.json()["dimension"] == 8
    assert agg.json()["normalized"] is True

    bad_rev = client.post(
        "/internal/v1/embeddings/aggregate",
        headers=headers,
        json={
            "modelId": "sentence-transformers/all-MiniLM-L6-v2",
            "modelRevision": "other-rev",
            "vectors": [vec_a, vec_b],
        },
    )
    assert bad_rev.status_code == 409
    assert bad_rev.json()["error"]["code"] == "INCOMPATIBLE_MODEL_VERSION"


def test_model_not_ready_returns_503() -> None:
    app = create_app(
        custom_settings=_test_settings(),
        custom_model_manager=_StubModelManager(ready=False),  # type: ignore[arg-type]
    )
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-internal-secret-value-1234"}

    assert client.get("/ready").status_code == 503
    res = client.post(
        "/internal/v1/embeddings",
        headers=headers,
        json={"items": [{"id": "1", "text": "Distributed Systems"}]},
    )
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "MODEL_NOT_READY"
