#!/usr/bin/env python3
"""Explicit local model preparation script for ASPRAS Intelligence.

Downloads the configured Sentence Transformer or ONNX model (default:
sentence-transformers/all-MiniLM-L6-v2) with trust_remote_code=False,
records the actual resolved Hugging Face commit revision and metadata,
verifies output dimension and normalization, and runs a quick inference smoke test.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import time
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import load_settings
from app.core.model_manager import resolve_device, resolve_model_snapshot, resolve_runtime
from app.core.onnx_backend import OnnxSentenceModel


def main() -> int:
    settings = load_settings()
    resolved_runtime = resolve_runtime(settings.runtime)
    resolved_device = resolve_device(settings.device, runtime=resolved_runtime)
    started = time.perf_counter()

    print(f"Preparing model: {settings.model_id} (runtime={resolved_runtime}, device={resolved_device})")

    snapshot_path = resolve_model_snapshot(
        settings,
        local_files_only=False,
        runtime=resolved_runtime,
    )
    resolved_revision = snapshot_path.name

    model: Any
    if resolved_runtime == "onnx":
        model = OnnxSentenceModel(snapshot_path, onnx_file=settings.onnx_file)
    else:
        from sentence_transformers import SentenceTransformer  # type: ignore

        model = SentenceTransformer(
            str(snapshot_path),
            device=resolved_device,
            local_files_only=True,
            trust_remote_code=False,
            model_kwargs={"use_safetensors": True},
        )

    actual_dimension = int(model.get_sentence_embedding_dimension())
    actual_max_seq = int(getattr(model, "max_seq_length", 256) or 256)
    if actual_dimension != settings.embedding_dimension:
        raise RuntimeError(
            f"Expected dimension {settings.embedding_dimension}, got {actual_dimension}"
        )

    smoke_vec = np.asarray(
        model.encode(
            ["Academic specialization: Software Engineering and Cybersecurity."],
            show_progress_bar=False,
            convert_to_numpy=True,
            normalize_embeddings=True,
        )[0],
        dtype=np.float32,
    )
    norm = float(np.linalg.norm(smoke_vec))
    if smoke_vec.shape != (actual_dimension,) or not np.all(np.isfinite(smoke_vec)) or abs(norm - 1.0) > 1e-3:
        raise RuntimeError(f"Smoke inference validation failed (shape={smoke_vec.shape}, norm={norm:.6f})")

    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    metadata_payload = {
        "modelId": settings.model_id,
        "revision": resolved_revision,
        "runtime": resolved_runtime,
        "dimension": actual_dimension,
        "maxSeqLength": actual_max_seq,
        "device": resolved_device,
        "normalized": True,
        "preprocessingVersion": settings.preprocessing_version,
        "representationVersion": settings.representation_version,
        "preparedAt": datetime.now(timezone.utc).isoformat(),
        "prepareDurationMs": elapsed_ms,
        "smokeVectorNorm": round(norm, 6),
    }

    metadata_file = ROOT / "data" / "model-metadata.json"
    metadata_file.parent.mkdir(parents=True, exist_ok=True)
    metadata_file.write_text(json.dumps(metadata_payload, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(metadata_payload, indent=2))
    print(f"Model prepared and verified in {elapsed_ms} ms. Metadata saved to {metadata_file.name}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
