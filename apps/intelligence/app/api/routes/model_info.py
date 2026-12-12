from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool

from app.core.model_manager import ModelManager
from app.core.security import verify_internal_secret
from app.schemas.model_info import ModelInfoResponse

router = APIRouter(prefix="/internal/v1/model", tags=["model"])


@router.get("/info", response_model=ModelInfoResponse, dependencies=[Depends(verify_internal_secret)])
async def get_model_info(request: Request) -> ModelInfoResponse:
    model_manager: ModelManager = request.app.state.model_manager
    meta = await run_in_threadpool(model_manager.ensure_loaded)
    return ModelInfoResponse(
        id=meta.id,
        revision=meta.revision,
        dimension=meta.dimension,
        maxSeqLength=meta.max_seq_length,
        normalized=meta.normalized,
        preprocessingVersion=meta.preprocessing_version,
        representationVersion=meta.representation_version,
        device=meta.device,
        packageVersions=meta.package_versions,
    )
