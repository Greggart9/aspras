from __future__ import annotations

from typing import Sequence
import numpy as np

from app.utils.errors import IntelligenceError


def validate_vector(
    vector: Sequence[float] | np.ndarray,
    *,
    expected_dimension: int | None = None,
    field_name: str = "vector",
) -> np.ndarray:
    try:
        arr = np.asarray(vector, dtype=np.float64)
    except (TypeError, ValueError) as exc:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_VALUE",
            message=f"{field_name} must contain numeric values.",
        ) from exc

    if arr.ndim != 1 or arr.size == 0:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_DIMENSION",
            message=f"{field_name} must be a non-empty 1-dimensional vector.",
        )

    if expected_dimension is not None and arr.shape[0] != expected_dimension:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_DIMENSION",
            message=f"{field_name} dimension {arr.shape[0]} does not match expected dimension {expected_dimension}.",
        )

    if not np.all(np.isfinite(arr)):
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_VALUE",
            message=f"{field_name} contains non-finite values (NaN or Infinity).",
        )

    norm = float(np.linalg.norm(arr))
    if not np.isfinite(norm) or norm <= 1e-12:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_VALUE",
            message=f"{field_name} must have a non-zero norm.",
        )

    return arr


def normalize_vector(
    vector: Sequence[float] | np.ndarray,
    *,
    expected_dimension: int | None = None,
    field_name: str = "vector",
) -> np.ndarray:
    arr = validate_vector(vector, expected_dimension=expected_dimension, field_name=field_name)
    norm = float(np.linalg.norm(arr))
    normalized = (arr / norm).astype(np.float32)
    if not np.all(np.isfinite(normalized)):
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_VALUE",
            message=f"Normalized {field_name} contains non-finite values.",
        )
    return normalized


def cosine_similarity(
    vector_a: Sequence[float] | np.ndarray,
    vector_b: Sequence[float] | np.ndarray,
    *,
    expected_dimension: int | None = None,
) -> float:
    a = validate_vector(vector_a, expected_dimension=expected_dimension, field_name="vectorA")
    b = validate_vector(vector_b, expected_dimension=expected_dimension, field_name="vectorB")

    if a.shape[0] != b.shape[0]:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_DIMENSION",
            message=f"Vector dimensions do not match ({a.shape[0]} vs {b.shape[0]}).",
        )

    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if not np.isfinite(denom) or denom <= 1e-12:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_VALUE",
            message="Cannot compute cosine similarity for zero-norm vectors.",
        )

    raw = float(np.dot(a, b) / denom)
    if not np.isfinite(raw):
        raise IntelligenceError(
            status_code=400,
            code="INVALID_VECTOR_VALUE",
            message="Cosine similarity calculation produced a non-finite value.",
        )
    return float(max(-1.0, min(1.0, raw)))
