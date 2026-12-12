from __future__ import annotations

import re
import unicodedata

from app.utils.errors import IntelligenceError

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")
_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200d\ufeff]")
_INLINE_WHITESPACE_RE = re.compile(r"[ \t\r\f\v]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{2,}")


def preprocess_text(
    text: str,
    *,
    max_chars: int = 24000,
    allow_empty: bool = False,
) -> str:
    """Deterministic text normalization suitable for Sentence Transformers.

    Preserves case, punctuation, academic terminology, and sentence boundaries
    while normalizing Unicode (NFKC), stripping control characters, and
    collapsing redundant whitespace.
    """
    if not isinstance(text, str):
        raise IntelligenceError(
            status_code=400,
            code="INVALID_EMBEDDING_INPUT",
            message="Input text must be a string.",
        )

    normalized = unicodedata.normalize("NFKC", text)
    normalized = _ZERO_WIDTH_RE.sub("", normalized)
    normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")
    normalized = _CONTROL_CHARS_RE.sub(" ", normalized)

    lines = [
        _INLINE_WHITESPACE_RE.sub(" ", line).strip()
        for line in normalized.split("\n")
    ]
    cleaned = "\n".join(line for line in lines if line)
    cleaned = _MULTI_NEWLINE_RE.sub("\n", cleaned).strip()

    if not cleaned:
        if allow_empty:
            return ""
        raise IntelligenceError(
            status_code=400,
            code="EMPTY_TEXT",
            message="Text input cannot be empty after normalization.",
        )

    if len(cleaned) > max_chars:
        raise IntelligenceError(
            status_code=413,
            code="INPUT_TOO_LARGE",
            message=f"Input text exceeds maximum supported length of {max_chars} characters.",
        )

    return cleaned
