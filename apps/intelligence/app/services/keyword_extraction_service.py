from __future__ import annotations

from dataclasses import dataclass
import time
from typing import Sequence

from app.core.model_manager import ModelManager, ModelMetadata
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService
from app.services.keyword_candidates import extract_keyword_candidates
from app.services.mmr_service import MmrCandidate, select_diverse_mmr
from app.services.similarity_service import cosine_similarity, validate_vector
from app.utils.errors import IntelligenceError
from app.utils.logging import get_logger, log_event

logger = get_logger("aspras.intelligence.keywords")

KEYWORD_EXTRACTION_METHODOLOGY_VERSION = "keybert-mmr-v1"
DEFAULT_MAX_KEYWORDS = 8
DEFAULT_MAX_CANDIDATES = 48
DEFAULT_MMR_LAMBDA = 0.7


@dataclass(frozen=True)
class ExtractedKeywordItem:
    phrase: str
    normalized_phrase: str
    relevance_score: float
    rank: int


@dataclass(frozen=True)
class KeywordExtractionResult:
    model: ModelMetadata
    methodology_version: str
    use_mmr: bool
    mmr_lambda: float
    candidate_count: int
    status: str  # "EXTRACTED" | "NO_CANDIDATES"
    keywords: list[ExtractedKeywordItem]
    duration_ms: float


class KeywordExtractionService:
    def __init__(self, model_manager: ModelManager, embedding_service: EmbeddingService) -> None:
        self._model_manager = model_manager
        self._embedding_service = embedding_service

    def extract_keywords(
        self,
        title: str,
        abstract: str,
        *,
        publication_vector: Sequence[float] | None = None,
        max_keywords: int = DEFAULT_MAX_KEYWORDS,
        max_candidates: int = DEFAULT_MAX_CANDIDATES,
        use_mmr: bool = True,
        mmr_lambda: float = DEFAULT_MMR_LAMBDA,
        request_id: str | None = None,
    ) -> KeywordExtractionResult:
        if max_keywords < 1 or max_keywords > 15:
            raise IntelligenceError(
                status_code=400,
                code="INVALID_CLASSIFICATION_CONFIG",
                message="maxKeywords must be between 1 and 15.",
            )
        if max_candidates < 1 or max_candidates > 120:
            raise IntelligenceError(
                status_code=400,
                code="INVALID_CLASSIFICATION_CONFIG",
                message="maxCandidates must be between 1 and 120.",
            )

        started = time.perf_counter()
        meta = self._model_manager.ensure_loaded()

        candidates = extract_keyword_candidates(
            title,
            abstract,
            max_candidates=max_candidates,
        )
        if not candidates:
            return KeywordExtractionResult(
                model=meta,
                methodology_version=KEYWORD_EXTRACTION_METHODOLOGY_VERSION,
                use_mmr=use_mmr,
                mmr_lambda=mmr_lambda,
                candidate_count=0,
                status="NO_CANDIDATES",
                keywords=[],
                duration_ms=round((time.perf_counter() - started) * 1000.0, 2),
            )

        # Resolve compatible document embedding (reuse verified Phase 13 vector if supplied)
        if publication_vector is not None:
            doc_vec = validate_vector(
                publication_vector,
                expected_dimension=meta.dimension,
                field_name="publicationVector",
            ).tolist()
        else:
            combined_text = f"Title: {title.strip()}\nAbstract: {abstract.strip()}".strip()
            doc_res = self._embedding_service.generate_embeddings(
                [
                    EmbeddingInputItem(
                        id="doc",
                        text=combined_text,
                        context_prefix=f"Title: {title.strip()}" if title.strip() else None,
                    )
                ],
                request_id=request_id,
            )
            doc_vec = doc_res.items[0].embedding

        # Encode all candidate phrases in bounded inference batches via the already-loaded model
        cand_texts = [c.phrase for c in candidates]
        cand_matrix = self._model_manager.encode_texts(cand_texts)
        if cand_matrix.shape[0] != len(candidates) or cand_matrix.shape[1] != meta.dimension:
            raise IntelligenceError(
                status_code=500,
                code="INVALID_VECTOR_DIMENSION",
                message="Candidate phrase embeddings returned unexpected dimensions.",
            )

        by_norm = {c.normalized_phrase: c for c in candidates}

        if use_mmr:
            mmr_inputs = [
                MmrCandidate(id=c.normalized_phrase, vector=cand_matrix[idx].tolist())
                for idx, c in enumerate(candidates)
            ]
            selected = select_diverse_mmr(
                doc_vec,
                mmr_inputs,
                expected_dimension=meta.dimension,
                top_k=max_keywords,
                lambda_param=mmr_lambda,
            )
            extracted = [
                ExtractedKeywordItem(
                    phrase=by_norm[item.id].phrase,
                    normalized_phrase=item.id,
                    relevance_score=item.document_similarity,
                    rank=item.rank,
                )
                for item in selected
            ]
        else:
            scored = [
                (
                    c,
                    cosine_similarity(
                        cand_matrix[idx],
                        doc_vec,
                        expected_dimension=meta.dimension,
                    ),
                )
                for idx, c in enumerate(candidates)
            ]
            scored.sort(key=lambda pair: (-pair[1], pair[0].normalized_phrase))
            extracted = [
                ExtractedKeywordItem(
                    phrase=cand.phrase,
                    normalized_phrase=cand.normalized_phrase,
                    relevance_score=round(score, 6),
                    rank=idx + 1,
                )
                for idx, (cand, score) in enumerate(scored[:max_keywords])
            ]

        duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
        log_event(
            logger,
            "keywords_extracted",
            requestId=request_id,
            candidateCount=len(candidates),
            extractedCount=len(extracted),
            useMmr=use_mmr,
            mmrLambda=mmr_lambda,
            durationMs=duration_ms,
        )
        return KeywordExtractionResult(
            model=meta,
            methodology_version=KEYWORD_EXTRACTION_METHODOLOGY_VERSION,
            use_mmr=use_mmr,
            mmr_lambda=mmr_lambda,
            candidate_count=len(candidates),
            status="EXTRACTED" if extracted else "NO_CANDIDATES",
            keywords=extracted,
            duration_ms=duration_ms,
        )
