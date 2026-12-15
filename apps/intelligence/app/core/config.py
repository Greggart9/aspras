from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import PurePosixPath
from dotenv import load_dotenv

load_dotenv()

PREPROCESSING_VERSION = "v1"
REPRESENTATION_VERSION = "v1"


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _parse_int(name: str, default: int, *, minimum: int, maximum: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        parsed = int(raw.strip())
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer") from exc
    if parsed < minimum or parsed > maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}")
    return parsed


@dataclass(frozen=True)
class Settings:
    app_env: str
    host: str
    port: int
    model_id: str
    model_revision: str | None
    device: str
    embedding_dimension: int
    batch_size: int
    max_batch_items: int
    max_text_chars: int
    max_chunks_per_document: int
    chunk_tokens: int
    chunk_overlap: int
    max_request_bytes: int
    max_concurrent_inferences: int
    local_files_only: bool
    eager_load_model: bool
    internal_secret: str
    runtime: str = "auto"
    onnx_file: str = "onnx/model.onnx"
    preprocessing_version: str = PREPROCESSING_VERSION
    representation_version: str = REPRESENTATION_VERSION


def load_settings() -> Settings:
    model_id = (
        os.getenv("INTELLIGENCE_MODEL_ID")
        or os.getenv("MODEL_NAME")
        or "sentence-transformers/all-MiniLM-L6-v2"
    ).strip()

    raw_revision = (os.getenv("INTELLIGENCE_MODEL_REVISION") or "").strip()
    model_revision = raw_revision if raw_revision and raw_revision != "actual-resolved-revision" else None

    device = (os.getenv("INTELLIGENCE_DEVICE") or "cpu").strip().lower()
    if device not in {"cpu", "auto", "mps"}:
        raise ValueError("INTELLIGENCE_DEVICE must be one of: cpu, auto, mps")

    runtime = (os.getenv("INTELLIGENCE_RUNTIME") or "auto").strip().lower()
    if runtime not in {"auto", "sentence_transformers", "onnx"}:
        raise ValueError("INTELLIGENCE_RUNTIME must be one of: auto, sentence_transformers, onnx")

    onnx_file = (os.getenv("INTELLIGENCE_ONNX_FILE") or "onnx/model.onnx").strip()
    artifact_path = PurePosixPath(onnx_file)
    if (not artifact_path.name or artifact_path.is_absolute() or
            ".." in artifact_path.parts or "\\" in onnx_file or "\0" in onnx_file):
        raise ValueError("INTELLIGENCE_ONNX_FILE must be a non-empty relative path")

    chunk_tokens = _parse_int("INTELLIGENCE_CHUNK_TOKENS", 220, minimum=32, maximum=512)
    chunk_overlap = _parse_int("INTELLIGENCE_CHUNK_OVERLAP", 32, minimum=0, maximum=128)
    if chunk_overlap >= chunk_tokens:
        raise ValueError("INTELLIGENCE_CHUNK_OVERLAP must be smaller than INTELLIGENCE_CHUNK_TOKENS")

    app_env = (os.getenv("APP_ENV") or "development").strip().lower()
    internal_secret = (os.getenv("INTELLIGENCE_INTERNAL_SECRET") or "").strip()
    if app_env == "production" and (len(internal_secret) < 16 or internal_secret.startswith("replace-with-")):
        raise ValueError("INTELLIGENCE_INTERNAL_SECRET must be a real secret of at least 16 characters in production")

    return Settings(
        app_env=app_env,
        host=(os.getenv("HOST") or "127.0.0.1").strip(),
        port=_parse_int("PORT", 8000, minimum=1, maximum=65535),
        model_id=model_id,
        model_revision=model_revision,
        device=device,
        embedding_dimension=_parse_int("INTELLIGENCE_EMBEDDING_DIMENSION", 384, minimum=16, maximum=4096),
        batch_size=_parse_int("INTELLIGENCE_BATCH_SIZE", 16, minimum=1, maximum=64),
        max_batch_items=_parse_int("INTELLIGENCE_MAX_BATCH_ITEMS", 16, minimum=1, maximum=32),
        max_text_chars=_parse_int("INTELLIGENCE_MAX_TEXT_CHARS", 24000, minimum=256, maximum=100000),
        max_chunks_per_document=_parse_int("INTELLIGENCE_MAX_CHUNKS_PER_DOCUMENT", 32, minimum=1, maximum=64),
        chunk_tokens=chunk_tokens,
        chunk_overlap=chunk_overlap,
        max_request_bytes=_parse_int("INTELLIGENCE_MAX_REQUEST_BYTES", 524288, minimum=16384, maximum=2097152),
        max_concurrent_inferences=_parse_int("INTELLIGENCE_MAX_CONCURRENT_INFERENCES", 2, minimum=1, maximum=8),
        local_files_only=_parse_bool(os.getenv("INTELLIGENCE_LOCAL_FILES_ONLY"), True),
        eager_load_model=_parse_bool(os.getenv("INTELLIGENCE_EAGER_LOAD"), False),
        internal_secret=internal_secret,
        runtime=runtime,
        onnx_file=onnx_file,
    )


settings = load_settings()

# Backward-compatible module constants
APP_ENV = settings.app_env
HOST = settings.host
PORT = settings.port
MODEL_NAME = settings.model_id
