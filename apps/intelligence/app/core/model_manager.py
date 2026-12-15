from __future__ import annotations

from dataclasses import dataclass
from importlib import metadata as importlib_metadata
from importlib import util as importlib_util
from pathlib import Path
import threading
import time
from typing import Any, Sequence

import numpy as np

from app.core.config import Settings
from app.core.onnx_backend import OnnxSentenceModel
from app.utils.errors import IntelligenceError
from app.utils.logging import get_logger, log_event

logger = get_logger("aspras.intelligence.model")


@dataclass(frozen=True)
class ModelMetadata:
    id: str
    revision: str
    dimension: int
    max_seq_length: int
    normalized: bool
    preprocessing_version: str
    representation_version: str
    device: str
    package_versions: dict[str, str]


def _installed_package_versions() -> dict[str, str]:
    versions: dict[str, str] = {}
    for pkg in (
        "sentence-transformers",
        "torch",
        "transformers",
        "onnxruntime",
        "tokenizers",
        "numpy",
        "scikit-learn",
        "fastapi",
    ):
        try:
            versions[pkg] = importlib_metadata.version(pkg)
        except importlib_metadata.PackageNotFoundError:
            continue
    return versions


def resolve_runtime(configured_runtime: str) -> str:
    requested = configured_runtime.strip().lower()
    if requested in {"sentence_transformers", "onnx"}:
        return requested

    has_sbert = importlib_util.find_spec("sentence_transformers") is not None
    if has_sbert:
        return "sentence_transformers"

    has_onnx = (
        importlib_util.find_spec("onnxruntime") is not None
        and importlib_util.find_spec("tokenizers") is not None
    )
    if has_onnx:
        return "onnx"

    return "sentence_transformers"


def resolve_device(configured_device: str, *, runtime: str = "sentence_transformers") -> str:
    if runtime == "onnx":
        return "cpu"

    requested = configured_device.strip().lower()
    if requested == "cpu":
        return "cpu"

    try:
        import torch  # type: ignore

        mps_available = bool(
            hasattr(torch, "backends")
            and hasattr(torch.backends, "mps")
            and torch.backends.mps.is_available()
        )
    except Exception:
        mps_available = False

    if requested == "mps":
        return "mps" if mps_available else "cpu"
    if requested == "auto":
        return "mps" if mps_available else "cpu"
    return "cpu"


def resolve_model_snapshot(
    settings: Settings,
    *,
    local_files_only: bool,
    runtime: str | None = None,
) -> Path:
    from huggingface_hub import snapshot_download

    effective_runtime = resolve_runtime(runtime or settings.runtime)
    if effective_runtime == "onnx":
        return Path(
            snapshot_download(
                repo_id=settings.model_id,
                revision=settings.model_revision,
                local_files_only=local_files_only,
                allow_patterns=[
                    "config.json",
                    "sentence_bert_config.json",
                    "tokenizer.json",
                    "tokenizer_config.json",
                    "special_tokens_map.json",
                    "vocab.txt",
                    settings.onnx_file,
                ],
            )
        )

    return Path(
        snapshot_download(
            repo_id=settings.model_id,
            revision=settings.model_revision,
            local_files_only=local_files_only,
            ignore_patterns=["onnx/*", "openvino/*", "*.bin", "*.h5", "*.ot", "*.msgpack"],
        )
    )


class ModelManager:
    """Thread-safe, bounded-concurrency Sentence Transformer / ONNX lifecycle manager."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._lock = threading.Lock()
        self._inference_semaphore = threading.Semaphore(settings.max_concurrent_inferences)
        self._model: Any | None = None
        self._metadata: ModelMetadata | None = None
        self._last_error: str | None = None
        self._load_duration_ms: float | None = None

    @property
    def is_loaded(self) -> bool:
        return self._model is not None and self._metadata is not None

    @property
    def last_error(self) -> str | None:
        return self._last_error

    @property
    def load_duration_ms(self) -> float | None:
        return self._load_duration_ms

    @property
    def metadata(self) -> ModelMetadata | None:
        return self._metadata

    def load(self) -> ModelMetadata:
        with self._lock:
            if self._model is not None and self._metadata is not None:
                return self._metadata

            started = time.perf_counter()
            resolved_runtime = resolve_runtime(self._settings.runtime)
            resolved_device = resolve_device(self._settings.device, runtime=resolved_runtime)
            try:
                snapshot = resolve_model_snapshot(
                    self._settings,
                    local_files_only=self._settings.local_files_only,
                    runtime=resolved_runtime,
                )

                if resolved_runtime == "onnx":
                    model: Any = OnnxSentenceModel(snapshot, onnx_file=self._settings.onnx_file)
                else:
                    from sentence_transformers import SentenceTransformer  # type: ignore

                    model = SentenceTransformer(
                        str(snapshot),
                        device=resolved_device,
                        local_files_only=True,
                        trust_remote_code=False,
                        model_kwargs={"use_safetensors": True},
                    )

                actual_dim = int(model.get_sentence_embedding_dimension())
                if actual_dim != self._settings.embedding_dimension:
                    raise IntelligenceError(
                        status_code=500,
                        code="INCOMPATIBLE_MODEL_VERSION",
                        message=(
                            f"Loaded model dimension {actual_dim} does not match configured "
                            f"dimension {self._settings.embedding_dimension}."
                        ),
                    )

                actual_max_seq = int(getattr(model, "max_seq_length", 256) or 256)
                self._model = model
                self._metadata = ModelMetadata(
                    id=self._settings.model_id,
                    revision=snapshot.name,
                    dimension=actual_dim,
                    max_seq_length=actual_max_seq,
                    normalized=True,
                    preprocessing_version=self._settings.preprocessing_version,
                    representation_version=self._settings.representation_version,
                    device=resolved_device,
                    package_versions=_installed_package_versions(),
                )
                self._last_error = None
                self._load_duration_ms = round((time.perf_counter() - started) * 1000.0, 2)

                log_event(
                    logger,
                    "model_loaded",
                    runtime=resolved_runtime,
                    modelId=self._metadata.id,
                    modelRevision=self._metadata.revision,
                    dimension=self._metadata.dimension,
                    maxSeqLength=self._metadata.max_seq_length,
                    device=self._metadata.device,
                    loadDurationMs=self._load_duration_ms,
                )
                return self._metadata
            except IntelligenceError as exc:
                self._last_error = exc.code
                raise
            except Exception as exc:
                self._last_error = type(exc).__name__
                log_event(
                    logger,
                    "model_load_failed",
                    runtime=resolved_runtime,
                    modelId=self._settings.model_id,
                    errorType=type(exc).__name__,
                )
                raise IntelligenceError(
                    status_code=503,
                    code="MODEL_NOT_READY",
                    message=(
                        "Configured embedding model is unavailable locally. "
                        "Run pnpm intelligence:prepare-model before inference."
                    ),
                ) from exc

    def ensure_loaded(self) -> ModelMetadata:
        if self._model is not None and self._metadata is not None:
            return self._metadata
        return self.load()

    def get_tokenizer(self) -> Any:
        self.ensure_loaded()
        return self._model.tokenizer

    def encode_texts(self, texts: Sequence[str], *, batch_size: int | None = None) -> np.ndarray:
        self.ensure_loaded()
        effective_batch = batch_size or self._settings.batch_size
        with self._inference_semaphore:
            try:
                vectors = self._model.encode(
                    list(texts),
                    batch_size=effective_batch,
                    show_progress_bar=False,
                    convert_to_numpy=True,
                    normalize_embeddings=True,
                )
            except Exception as exc:
                log_event(logger, "inference_failed", errorType=type(exc).__name__, batchSize=len(texts))
                raise IntelligenceError(
                    status_code=500,
                    code="INFERENCE_FAILED",
                    message="Model inference failed while generating embeddings.",
                ) from exc

        arr = np.asarray(vectors, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        return arr

    def shutdown(self) -> None:
        with self._lock:
            self._model = None
            self._metadata = None
            log_event(logger, "model_unloaded")
