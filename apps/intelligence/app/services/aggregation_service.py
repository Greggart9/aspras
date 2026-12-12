from __future__ import annotations

from typing import Sequence
import numpy as np

from app.services.similarity_service import normalize_vector, validate_vector
from app.utils.errors import IntelligenceError


def aggregate_vectors(
    vectors: Sequence[Sequence[float] | np.ndarray],
    *,
    weights: Sequence[float] | None = None,
    expected_dimension: int | None = None,
    normalize_inputs: bool = True,
) -> list[float]:
    """Compute a normalized mean or weighted mean over compatible vectors."""
    if not vectors:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_EMBEDDING_INPUT",
            message="At least one vector is required for aggregation.",
        )

    dim = expected_dimension
    prepared: list[np.ndarray] = []

    for index, raw in enumerate(vectors):
        arr = (
            normalize_vector(raw, expected_dimension=dim, field_name=f"vectors[{index}]").astype(np.float64)
            if normalize_inputs
            else validate_vector(raw, expected_dimension=dim, field_name=f"vectors[{index}]")
        )
        if dim is None:
            dim = arr.shape[0]
        prepared.append(arr)

    if weights is not None:
        if len(weights) != len(prepared):
            raise IntelligenceError(
                status_code=400,
                code="INVALID_EMBEDDING_INPUT",
                message="Weights length must match vectors length.",
            )
        weight_arr = np.asarray(weights, dtype=np.float64)
        if not np.all(np.isfinite(weight_arr)) or np.any(weight_arr < 0.0):
            raise IntelligenceError(
                status_code=400,
                code="INVALID_EMBEDDING_INPUT",
                message="Aggregation weights must be finite non-negative numbers.",
            )
        total_weight = float(np.sum(weight_arr))
        if not np.isfinite(total_weight) or total_weight <= 1e-12:
            raise IntelligenceError(
                status_code=400,
                code="INVALID_EMBEDDING_INPUT",
                message="Aggregation weights must have a positive total.",
            )
        normalized_weights = weight_arr / total_weight
        combined = np.zeros(dim, dtype=np.float64)
        for vec, weight in zip(prepared, normalized_weights):
            combined += vec * weight
    else:
        combined = np.mean(np.stack(prepared, axis=0), axis=0)

    final_vec = normalize_vector(combined, expected_dimension=dim, field_name="aggregateVector")
    return [float(x) for x in final_vec.tolist()]
