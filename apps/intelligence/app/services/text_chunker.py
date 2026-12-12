from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

from app.utils.errors import IntelligenceError


class TokenizerLike(Protocol):
    def encode(self, text: str, add_special_tokens: bool = False) -> list[int]: ...
    def decode(self, token_ids: list[int], skip_special_tokens: bool = True) -> str: ...


@dataclass(frozen=True)
class TextChunk:
    index: int
    text: str
    token_count: int


def chunk_text_by_tokens(
    text: str,
    tokenizer: Any,
    *,
    max_seq_length: int,
    target_chunk_tokens: int = 220,
    overlap_tokens: int = 32,
    max_chunks: int = 32,
    context_prefix: str | None = None,
) -> list[TextChunk]:
    """Token-aware deterministic chunking that respects model sequence limits.

    Accounts for special tokens ([CLS]/[SEP]) and optional bounded context
    prefix (such as a publication title) without silently discarding text.
    """
    special_tokens = 2
    if hasattr(tokenizer, "num_special_tokens_to_add"):
        try:
            special_tokens = max(2, int(tokenizer.num_special_tokens_to_add(pair=False)))
        except Exception:
            special_tokens = 2

    max_content_tokens = max(16, max_seq_length - special_tokens)
    effective_target = min(target_chunk_tokens, max_content_tokens)

    all_token_ids: list[int] = list(tokenizer.encode(text, add_special_tokens=False))
    if not all_token_ids:
        raise IntelligenceError(
            status_code=400,
            code="EMPTY_TEXT",
            message="Text produced zero tokens after preprocessing.",
        )

    if len(all_token_ids) <= max_content_tokens:
        return [TextChunk(index=0, text=text, token_count=len(all_token_ids))]

    prefix_ids: list[int] = []
    prefix_text = ""
    if context_prefix and context_prefix.strip():
        candidate_prefix = context_prefix.strip()
        candidate_ids = list(tokenizer.encode(candidate_prefix, add_special_tokens=False))
        # Cap prefix at 25% of target chunk tokens so title never starves body tokens
        max_prefix_tokens = max(16, effective_target // 4)
        if len(candidate_ids) > max_prefix_tokens:
            candidate_ids = candidate_ids[:max_prefix_tokens]
            candidate_prefix = tokenizer.decode(candidate_ids, skip_special_tokens=True).strip()
            candidate_ids = list(tokenizer.encode(candidate_prefix, add_special_tokens=False))
        if candidate_ids and len(candidate_ids) < effective_target - 16:
            prefix_ids = candidate_ids
            prefix_text = candidate_prefix

    body_budget = effective_target - len(prefix_ids)
    effective_overlap = min(overlap_tokens, max(0, body_budget // 3))
    step = max(1, body_budget - effective_overlap)

    chunks: list[TextChunk] = []
    start = 0
    total = len(all_token_ids)

    while start < total:
        end = min(start + body_budget, total)
        slice_ids = all_token_ids[start:end]
        decoded_body = tokenizer.decode(slice_ids, skip_special_tokens=True).strip()

        if prefix_text and start > 0:
            chunk_text = f"{prefix_text}\n{decoded_body}".strip()
        else:
            chunk_text = decoded_body

        # Re-verify tokenized length stays strictly within max_content_tokens
        verified_ids = list(tokenizer.encode(chunk_text, add_special_tokens=False))
        if len(verified_ids) > max_content_tokens:
            verified_ids = verified_ids[:max_content_tokens]
            chunk_text = tokenizer.decode(verified_ids, skip_special_tokens=True).strip()

        if chunk_text:
            chunks.append(
                TextChunk(
                    index=len(chunks),
                    text=chunk_text,
                    token_count=len(verified_ids),
                )
            )
            if len(chunks) > max_chunks:
                raise IntelligenceError(
                    status_code=413,
                    code="INPUT_TOO_LARGE",
                    message=(
                        f"Document requires more than the maximum supported {max_chunks} "
                        "token chunks."
                    ),
                )

        if end >= total:
            break
        start += step

    if not chunks:
        raise IntelligenceError(
            status_code=400,
            code="EMPTY_TEXT",
            message="Text produced no valid chunks after tokenization.",
        )

    return chunks
