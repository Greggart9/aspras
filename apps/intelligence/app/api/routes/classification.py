from __future__ import annotations

import time
from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool

from app.core.model_manager import ModelManager
from app.core.security import verify_internal_secret
from app.schemas.classification import (
    ClassificationRequest,
    ClassificationResponse,
    ClassificationSuggestionOutput,
)
from app.services.classification_service import (
    CategoryVectorCandidate,
    classify_publication_vector,
)
from app.utils.errors import IntelligenceError
from app.utils.logging import get_logger, log_event

logger = get_logger("aspras.intelligence.classification")
router = APIRouter(prefix="/internal/v1/classification", tags=["classification"])


@router.post("", response_model=ClassificationResponse, dependencies=[Depends(verify_internal_secret)])
async def classify_publication(
    payload: ClassificationRequest,
    request: Request,
) -> ClassificationResponse:
    started = time.perf_counter()
    model_manager: ModelManager = request.app.state.model_manager
    meta = await run_in_threadpool(model_manager.ensure_loaded)

    if payload.modelId != meta.id or payload.modelRevision != meta.revision:
        raise IntelligenceError(
            status_code=409,
            code="INCOMPATIBLE_MODEL_VERSION",
            message="Classification vectors must match the active model identity and revision.",
        )

    candidates = [
        CategoryVectorCandidate(area_id=c.areaId, vector=c.vector)
        for c in payload.categories
    ]
    result = await run_in_threadpool(
        classify_publication_vector,
        payload.publicationVector,
        candidates,
        expected_dimension=meta.dimension,
        threshold=payload.threshold,
        max_labels=payload.maxLabels,
    )

    log_event(
        logger,
        "publication_classified",
        requestId=payload.requestId,
        modelId=meta.id,
        modelRevision=meta.revision,
        taxonomyVersion=payload.taxonomyVersion,
        categoryCount=result.evaluated_category_count,
        suggestedCount=len(result.suggestions),
        status=result.status,
        durationMs=round((time.perf_counter() - started) * 1000.0, 2),
    )

    return ClassificationResponse(
        status=result.status,
        modelId=meta.id,
        modelRevision=meta.revision,
        taxonomyVersion=payload.taxonomyVersion,
        methodologyVersion=result.methodology_version,
        threshold=result.threshold,
        maxLabels=result.max_labels,
        evaluatedCategoryCount=result.evaluated_category_count,
        suggestions=[
            ClassificationSuggestionOutput(
                areaId=s.area_id,
                similarityScore=s.similarity_score,
                rank=s.rank,
            )
            for s in result.suggestions
        ],
    )
