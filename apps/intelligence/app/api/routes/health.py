from fastapi import APIRouter
from app.core.config import APP_ENV

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    return {
        "status": "ok",
        "service": "aspras-intelligence",
        "environment": APP_ENV,
        "model_loaded": False,
    }
