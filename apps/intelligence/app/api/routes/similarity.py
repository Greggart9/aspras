from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool

from app.core.security import verify_internal_secret
from app.schemas.similarity import SimilarityRequest, SimilarityResponse, SimilarityResultItem
from app.services.similarity_service import cosine_similarity
from app.utils.errors import IntelligenceError

router = APIRouter(prefix="/internal/v1/similarity", tags=["similarity"])


@router.post("", response_model=SimilarityResponse, dependencies=[Depends(verify_internal_secret)])
async def compute_similarity(
    payload: SimilarityRequest,
    request: Request,
) -> SimilarityResponse:
    seen: set[str] = set()
    for pair in payload.pairs:
        if pair.id in seen:
            raise IntelligenceError(
                status_code=400,
                code="INVALID_EMBEDDING_INPUT",
                message=f"Duplicate similarity pair identifier '{pair.id}'.",
            )
        seen.add(pair.id)

    def _compute() -> list[SimilarityResultItem]:
        results: list[SimilarityResultItem] = []
        for pair in payload.pairs:
            score = cosine_similarity(pair.vectorA, pair.vectorB)
            results.append(SimilarityResultItem(id=pair.id, similarity=score))
        return results

    items = await run_in_threadpool(_compute)
    return SimilarityResponse(items=items)
