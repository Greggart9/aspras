from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool

from app.core.model_manager import ModelManager
from app.core.security import verify_internal_secret
from app.schemas.embeddings import (
    AggregateEmbeddingsRequest,
    AggregateEmbeddingsResponse,
    EmbeddingModelSummary,
    EmbeddingRequest,
    EmbeddingResponse,
    EmbeddingResponseItem,
)
from app.services.aggregation_service import aggregate_vectors
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService
from app.utils.errors import IntelligenceError

router = APIRouter(prefix="/internal/v1/embeddings", tags=["embeddings"])


@router.post("", response_model=EmbeddingResponse, dependencies=[Depends(verify_internal_secret)])
@router.post("/batch", response_model=EmbeddingResponse, dependencies=[Depends(verify_internal_secret)])
async def create_embeddings(
    payload: EmbeddingRequest,
    request: Request,
) -> EmbeddingResponse:
    embedding_service: EmbeddingService = request.app.state.embedding_service
    inputs = [
        EmbeddingInputItem(
            id=item.id,
            text=item.text,
            context_prefix=item.contextPrefix,
        )
        for item in payload.items
    ]
    result = await run_in_threadpool(
        embedding_service.generate_embeddings,
        inputs,
        request_id=payload.requestId,
    )
    meta = result.model
    return EmbeddingResponse(
        model=EmbeddingModelSummary(
            id=meta.id,
            revision=meta.revision,
            dimension=meta.dimension,
            maxSeqLength=meta.max_seq_length,
            preprocessingVersion=meta.preprocessing_version,
            representationVersion=meta.representation_version,
            normalized=meta.normalized,
            device=meta.device,
        ),
        items=[
            EmbeddingResponseItem(
                id=item.id,
                embedding=item.embedding,
                chunkCount=item.chunk_count,
                tokenCount=item.token_count,
            )
            for item in result.items
        ],
    )


@router.post(
    "/aggregate",
    response_model=AggregateEmbeddingsResponse,
    dependencies=[Depends(verify_internal_secret)],
)
async def aggregate_embeddings(
    payload: AggregateEmbeddingsRequest,
    request: Request,
) -> AggregateEmbeddingsResponse:
    model_manager: ModelManager = request.app.state.model_manager
    meta = await run_in_threadpool(model_manager.ensure_loaded)

    if payload.modelId != meta.id or payload.modelRevision != meta.revision:
        raise IntelligenceError(
            status_code=409,
            code="INCOMPATIBLE_MODEL_VERSION",
            message="Requested aggregation model identity or revision does not match the active model.",
        )

    aggregated = await run_in_threadpool(
        aggregate_vectors,
        payload.vectors,
        weights=payload.weights,
        expected_dimension=meta.dimension,
        normalize_inputs=True,
    )
    return AggregateEmbeddingsResponse(
        modelId=meta.id,
        modelRevision=meta.revision,
        dimension=meta.dimension,
        normalized=True,
        vectorCount=len(payload.vectors),
        embedding=aggregated,
    )
