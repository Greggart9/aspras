from __future__ import annotations

from starlette.requests import ClientDisconnect, Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.utils.errors import IntelligenceError


class RequestBodyLimit:
    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request = Request(scope, receive=receive)
        content_length = request.headers.get("content-length", "")
        if content_length.isascii() and content_length.isdecimal() and int(content_length) > self.max_bytes:
            await self.reject(scope, receive, send)
            return

        body = bytearray()
        try:
            async for chunk in request.stream():
                if len(body) + len(chunk) > self.max_bytes:
                    await self.reject(scope, receive, send)
                    return
                body.extend(chunk)
        except ClientDisconnect:
            return

        sent = False

        async def replay() -> Message:
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, replay, send)

    async def reject(self, scope: Scope, receive: Receive, send: Send) -> None:
        error = IntelligenceError(
            status_code=413,
            code="INPUT_TOO_LARGE",
            message=f"Request body exceeds limit of {self.max_bytes} bytes.",
        )
        await JSONResponse(status_code=413, content=error.to_payload())(scope, receive, send)
