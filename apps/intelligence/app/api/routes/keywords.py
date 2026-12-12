from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool

from app.core.model_manager import ModelManager
from app.core.security import verify_internal_secret
from app.schemas.keywords import (
    ExtractedKeywordOutput,
    KeywordExtractionRequest,
    KeywordExtractionResponse,
)
from app.services.keyword_extraction_service import KeywordExtractionService
from app.utils.errors import IntelligenceError

router = APIRouter(prefix="/internal/v1/keywords", tags=["keywords"])


@router.post("/extract", response_model=KeywordExtractionResponse, dependencies=[Depends(verify_internal_secret)])
async def extract_keywords(
    payload: KeywordExtractionRequest,
    request: Request,
) -> KeywordExtractionResponse:
    model_manager: ModelManager = request.app.state.model_manager
    keyword_service: KeywordExtractionService = request.app.state.keyword_service
    meta = await run_in_threadpool(model_manager.ensure_loaded)

    if payload.publicationVector is not None:
        if (payload.modelId and payload.modelId != meta.id) or (
            payload.modelRevision and payload.modelRevision != meta.revision
        ):
            raise IntelligenceError(
                status_code=409,
                code="INCOMPATIBLE_MODEL_VERSION",
                message="Supplied publicationVector does not match active model identity or revision.",
            )

    result = await run_in_threadpool(
        keyword_service.extract_keywords,
        payload.title,
        payload.abstract,
        publication_vector=payload.publicationVector,
        max_keywords=payload.maxKeywords,
        max_candidates=payload.maxCandidates,
        use_mmr=payload.useMmr,
        mmr_lambda=payload.mmrLambda,
        request_id=payload.requestId,
    )

    return KeywordExtractionResponse(
        status=result.status,
        modelId=result.model.id,
        modelRevision=result.model.revision,
        methodologyVersion=result.methodology_version,
        useMmr=result.use_mmr,
        mmrLambda=result.mmr_lambda,
        candidateCount=result.candidate_count,
        keywords=[
            ExtractedKeywordOutput(
                phrase=kw.phrase,
                normalizedPhrase=kw.normalized_phrase,
                relevanceScore=kw.relevance_score,
                rank=kw.rank,
            )
            for kw in result.keywords
        ],
    )
