from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.api.routes.classification import router as classification_router
from app.api.routes.embeddings import router as embeddings_router
from app.api.routes.health import router as health_router
from app.api.routes.keywords import router as keywords_router
from app.api.routes.model_info import router as model_info_router
from app.api.routes.similarity import router as similarity_router
from app.core.config import Settings, load_settings
from app.core.model_manager import ModelManager
from app.core.request_limits import RequestBodyLimit
from app.services.embedding_service import EmbeddingService
from app.services.keyword_extraction_service import KeywordExtractionService
from app.utils.errors import IntelligenceError
from app.utils.logging import get_logger, log_event

logger = get_logger("aspras.intelligence.app")


def create_app(
    *,
    custom_settings: Settings | None = None,
    custom_model_manager: ModelManager | None = None,
) -> FastAPI:
    app_settings = custom_settings or load_settings()
    model_manager = custom_model_manager or ModelManager(app_settings)
    embedding_service = EmbeddingService(model_manager, app_settings)
    keyword_service = KeywordExtractionService(model_manager, embedding_service)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        if app_settings.eager_load_model and not model_manager.is_loaded:
            try:
                model_manager.load()
            except IntelligenceError as exc:
                log_event(logger, "eager_model_load_skipped", code=exc.code)
        yield
        model_manager.shutdown()

    application = FastAPI(
        title="ASPRAS Intelligence",
        version="0.2.0",
        lifespan=lifespan,
    )
    application.state.settings = app_settings
    application.state.internal_secret = app_settings.internal_secret
    application.state.model_manager = model_manager
    application.state.embedding_service = embedding_service
    application.state.keyword_service = keyword_service

    application.add_middleware(RequestBodyLimit, max_bytes=app_settings.max_request_bytes)

    @application.exception_handler(IntelligenceError)
    async def handle_intelligence_error(_request: Request, exc: IntelligenceError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.to_payload())

    @application.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        sanitized_details = [
            {
                "field": ".".join(str(part) for part in err.get("loc", [])),
                "message": str(err.get("msg", "Invalid input")),
                "code": str(err.get("type", "validation_error")),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=400,
            content={
                "success": False,
                "error": {
                    "code": "INVALID_EMBEDDING_INPUT",
                    "message": "Invalid intelligence service request payload.",
                    "details": sanitized_details,
                },
            },
        )

    @application.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        log_event(logger, "unhandled_exception", errorType=type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content={
                "success": False,
                "error": {
                    "code": "INFERENCE_FAILED",
                    "message": "An unexpected intelligence processing error occurred.",
                },
            },
        )

    application.include_router(health_router)
    application.include_router(model_info_router)
    application.include_router(embeddings_router)
    application.include_router(similarity_router)
    application.include_router(classification_router)
    application.include_router(keywords_router)
    return application


app = create_app()
