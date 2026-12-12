from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from app.services.similarity_service import cosine_similarity, validate_vector
from app.utils.errors import IntelligenceError

CLASSIFICATION_METHODOLOGY_VERSION = "embedding-cosine-multilabel-v1"
# Adjusted from initial provisional 0.45 to 0.35 based on Phase 14 validation-split sweep
DEFAULT_CLASSIFICATION_THRESHOLD = 0.35
DEFAULT_MAX_SUGGESTED_LABELS = 3
MAX_ALLOWED_CATEGORIES = 250


@dataclass(frozen=True)
class CategoryVectorCandidate:
    area_id: str
    vector: Sequence[float]


@dataclass(frozen=True)
class RankedCategorySuggestion:
    area_id: str
    similarity_score: float
    rank: int


@dataclass(frozen=True)
class ClassificationComputationResult:
    status: str  # "MATCHED" | "NO_MATCH"
    evaluated_category_count: int
    threshold: float
    max_labels: int
    methodology_version: str
    suggestions: list[RankedCategorySuggestion]


def classify_publication_vector(
    publication_vector: Sequence[float],
    categories: Sequence[CategoryVectorCandidate],
    *,
    expected_dimension: int,
    threshold: float = DEFAULT_CLASSIFICATION_THRESHOLD,
    max_labels: int = DEFAULT_MAX_SUGGESTED_LABELS,
) -> ClassificationComputationResult:
    """Rank active taxonomy categories by exact cosine similarity against a
    compatible publication vector and apply multi-label threshold + top-k rules.

    Cosine similarity is an uncalibrated semantic relevance score in [-1, 1],
    NOT a classification probability.
    """
    if not categories:
        raise IntelligenceError(
            status_code=400,
            code="EMPTY_TAXONOMY",
            message="At least one eligible research area candidate is required for classification.",
        )

    if len(categories) > MAX_ALLOWED_CATEGORIES:
        raise IntelligenceError(
            status_code=413,
            code="INPUT_TOO_LARGE",
            message=f"Taxonomy candidate count exceeds maximum limit of {MAX_ALLOWED_CATEGORIES}.",
        )

    if not (-1.0 <= threshold <= 1.0):
        raise IntelligenceError(
            status_code=400,
            code="INVALID_CLASSIFICATION_CONFIG",
            message="Classification similarity threshold must be between -1.0 and 1.0.",
        )

    if max_labels < 1 or max_labels > 10:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_CLASSIFICATION_CONFIG",
            message="maxLabels must be between 1 and 10.",
        )

    pub_arr = validate_vector(
        publication_vector,
        expected_dimension=expected_dimension,
        field_name="publicationVector",
    )

    seen_area_ids: set[str] = set()
    scored: list[tuple[str, float]] = []

    for idx, cat in enumerate(categories):
        if cat.area_id in seen_area_ids:
            raise IntelligenceError(
                status_code=400,
                code="INVALID_EMBEDDING_INPUT",
                message=f"Duplicate research area identifier '{cat.area_id}' in classification request.",
            )
        seen_area_ids.add(cat.area_id)

        cat_arr = validate_vector(
            cat.vector,
            expected_dimension=expected_dimension,
            field_name=f"categories[{idx}].vector",
        )
        score = cosine_similarity(pub_arr, cat_arr, expected_dimension=expected_dimension)
        scored.append((cat.area_id, score))

    # Deterministic descending similarity order, tie-break by stable area_id ascending
    scored.sort(key=lambda item: (-item[1], item[0]))

    selected = [
        RankedCategorySuggestion(
            area_id=area_id,
            similarity_score=round(score, 6),
            rank=rank_idx + 1,
        )
        for rank_idx, (area_id, score) in enumerate(
            [pair for pair in scored if pair[1] >= threshold][:max_labels]
        )
    ]

    return ClassificationComputationResult(
        status="MATCHED" if selected else "NO_MATCH",
        evaluated_category_count=len(scored),
        threshold=threshold,
        max_labels=max_labels,
        methodology_version=CLASSIFICATION_METHODOLOGY_VERSION,
        suggestions=selected,
    )
