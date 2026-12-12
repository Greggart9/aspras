from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.config import Settings
from app.core.model_manager import ModelManager

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request) -> dict[str, object]:
    settings: Settings = request.app.state.settings
    model_manager: ModelManager = request.app.state.model_manager
    return {
        "status": "ok",
        "service": "aspras-intelligence",
        "environment": settings.app_env,
        "model_loaded": model_manager.is_loaded,
    }


@router.get("/ready")
def ready(request: Request) -> JSONResponse:
    settings: Settings = request.app.state.settings
    model_manager: ModelManager = request.app.state.model_manager
    meta = model_manager.metadata

    if not model_manager.is_loaded or meta is None:
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "service": "aspras-intelligence",
                "modelLoaded": False,
                "modelId": settings.model_id,
                "dimension": settings.embedding_dimension,
                "device": settings.device,
                "preprocessingVersion": settings.preprocessing_version,
                "representationVersion": settings.representation_version,
                "reason": model_manager.last_error or "MODEL_NOT_LOADED",
            },
        )

    return JSONResponse(
        status_code=200,
        content={
            "status": "ready",
            "service": "aspras-intelligence",
            "modelLoaded": True,
            "modelId": meta.id,
            "modelRevision": meta.revision,
            "dimension": meta.dimension,
            "maxSeqLength": meta.max_seq_length,
            "device": meta.device,
            "preprocessingVersion": meta.preprocessing_version,
            "representationVersion": meta.representation_version,
        },
    )
