from __future__ import annotations

import hmac
from typing import Optional
from fastapi import Header, Request

from app.utils.errors import IntelligenceError


def verify_internal_secret(
    request: Request,
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> None:
    expected: str = getattr(request.app.state, "internal_secret", "")
    if not expected:
        raise IntelligenceError(
            status_code=503,
            code="SERVICE_UNAVAILABLE",
            message="Internal intelligence authentication is not configured.",
        )
    if not x_internal_secret or not hmac.compare_digest(x_internal_secret.encode("utf-8"), expected.encode("utf-8")):
        raise IntelligenceError(
            status_code=401,
            code="INVALID_INTERNAL_CREDENTIALS",
            message="Invalid internal service credentials.",
        )
