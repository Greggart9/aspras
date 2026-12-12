from __future__ import annotations

from dataclasses import dataclass
import time
from typing import Any, Sequence

from app.core.config import Settings
from app.core.model_manager import ModelManager, ModelMetadata
from app.services.aggregation_service import aggregate_vectors
from app.services.similarity_service import normalize_vector
from app.services.text_chunker import chunk_text_by_tokens
from app.services.text_preprocessor import preprocess_text
from app.utils.errors import IntelligenceError
from app.utils.logging import get_logger, log_event

logger = get_logger("aspras.intelligence.embeddings")


@dataclass(frozen=True)
class EmbeddingInputItem:
    id: str
    text: str
    context_prefix: str | None = None


@dataclass(frozen=True)
class EmbeddingOutputItem:
    id: str
    embedding: list[float]
    chunk_count: int
    token_count: int


@dataclass(frozen=True)
class EmbeddingBatchResult:
    model: ModelMetadata
    items: list[EmbeddingOutputItem]
    duration_ms: float


class EmbeddingService:
    def __init__(self, model_manager: ModelManager, settings: Settings) -> None:
        self._model_manager = model_manager
        self._settings = settings

    def generate_embeddings(
        self,
        items: Sequence[EmbeddingInputItem],
        *,
        request_id: str | None = None,
    ) -> EmbeddingBatchResult:
        if not items:
            raise IntelligenceError(
                status_code=400,
                code="INVALID_EMBEDDING_INPUT",
                message="At least one embedding input item is required.",
            )

        if len(items) > self._settings.max_batch_items:
            raise IntelligenceError(
                status_code=413,
                code="INPUT_TOO_LARGE",
                message=f"Batch exceeds maximum allowed size of {self._settings.max_batch_items} items.",
            )

        seen_ids: set[str] = set()
        for item in items:
            if item.id in seen_ids:
                raise IntelligenceError(
                    status_code=400,
                    code="INVALID_EMBEDDING_INPUT",
                    message=f"Duplicate item identifier '{item.id}' in embedding request.",
                )
            seen_ids.add(item.id)

        started = time.perf_counter()
        metadata = self._model_manager.ensure_loaded()
        tokenizer: Any = self._model_manager.get_tokenizer()

        # Preprocess and chunk every item deterministically before inference
        per_item_chunks: list[tuple[str, list[tuple[str, int]]]] = []
        flat_chunk_texts: list[str] = []

        for item in items:
            cleaned = preprocess_text(item.text, max_chars=self._settings.max_text_chars)
            cleaned_prefix = (
                preprocess_text(item.context_prefix, max_chars=512, allow_empty=True)
                if item.context_prefix
                else None
            )
            chunks = chunk_text_by_tokens(
                cleaned,
                tokenizer,
                max_seq_length=metadata.max_seq_length,
                target_chunk_tokens=self._settings.chunk_tokens,
                overlap_tokens=self._settings.chunk_overlap,
                max_chunks=self._settings.max_chunks_per_document,
                context_prefix=cleaned_prefix or None,
            )
            chunk_entries = [(c.text, c.token_count) for c in chunks]
            per_item_chunks.append((item.id, chunk_entries))
            flat_chunk_texts.extend(text for text, _ in chunk_entries)

        encoded = self._model_manager.encode_texts(
            flat_chunk_texts,
            batch_size=self._settings.batch_size,
        )

        if encoded.shape[0] != len(flat_chunk_texts) or encoded.shape[1] != metadata.dimension:
            raise IntelligenceError(
                status_code=500,
                code="INVALID_VECTOR_DIMENSION",
                message="Model returned unexpected embedding tensor dimensions.",
            )

        outputs: list[EmbeddingOutputItem] = []
        cursor = 0
        for item_id, chunk_entries in per_item_chunks:
            chunk_count = len(chunk_entries)
            chunk_vectors = encoded[cursor : cursor + chunk_count]
            cursor += chunk_count
            total_tokens = sum(tc for _, tc in chunk_entries)

            if chunk_count == 1:
                vec = normalize_vector(
                    chunk_vectors[0],
                    expected_dimension=metadata.dimension,
                    field_name=f"embedding[{item_id}]",
                )
                final_vector = [float(x) for x in vec.tolist()]
            else:
                # Token-weighted mean of L2-normalized chunk vectors, re-normalized to unit norm
                weights = [float(tc) for _, tc in chunk_entries]
                final_vector = aggregate_vectors(
                    [chunk_vectors[idx] for idx in range(chunk_count)],
                    weights=weights,
                    expected_dimension=metadata.dimension,
                    normalize_inputs=True,
                )

            outputs.append(
                EmbeddingOutputItem(
                    id=item_id,
                    embedding=final_vector,
                    chunk_count=chunk_count,
                    token_count=total_tokens,
                )
            )

        duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
        log_event(
            logger,
            "embeddings_generated",
            requestId=request_id,
            batchSize=len(outputs),
            totalChunks=len(flat_chunk_texts),
            modelId=metadata.id,
            modelRevision=metadata.revision,
            durationMs=duration_ms,
        )
        return EmbeddingBatchResult(model=metadata, items=outputs, duration_ms=duration_ms)
