from __future__ import annotations

import json
import logging
from typing import Any

_SENSITIVE_KEYS = {
    "text",
    "abstract",
    "biography",
    "password",
    "secret",
    "token",
    "authorization",
    "x-internal-secret",
    "embedding",
    "vector",
    "vectors",
    "email",
}


def get_logger(name: str = "aspras.intelligence") -> logging.Logger:
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
    return logger


def log_event(logger: logging.Logger, event: str, **fields: Any) -> None:
    sanitized = {
        k: v
        for k, v in fields.items()
        if k.lower() not in _SENSITIVE_KEYS
    }
    sanitized["event"] = event
    logger.info(json.dumps(sanitized, default=str))
