from __future__ import annotations

import math
import pytest

from app.services.aggregation_service import aggregate_vectors
from app.services.similarity_service import cosine_similarity, normalize_vector, validate_vector
from app.services.text_chunker import chunk_text_by_tokens
from app.services.text_preprocessor import preprocess_text
from app.utils.errors import IntelligenceError


class _WhitespaceTokenizer:
    """Deterministic lightweight tokenizer for unit testing token-aware chunking."""

    def __init__(self) -> None:
        self._vocab: dict[str, int] = {}
        self._inv: dict[int, str] = {}

    def num_special_tokens_to_add(self, pair: bool = False) -> int:
        return 2

    def encode(self, text: str, add_special_tokens: bool = False) -> list[int]:
        ids: list[int] = []
        for tok in text.split():
            if tok not in self._vocab:
                idx = len(self._vocab) + 1
                self._vocab[tok] = idx
                self._inv[idx] = tok
            ids.append(self._vocab[tok])
        return ids

    def decode(self, token_ids: list[int], skip_special_tokens: bool = True) -> str:
        return " ".join(self._inv[i] for i in token_ids if i in self._inv)


def test_text_preprocessing_preserves_semantics_and_normalizes_unicode() -> None:
    raw = "  \u200bＦｉｅｌｄ\t\tResearch:\x00  Software Engineering & Cybersecurity!\r\n\r\n   PhD in AI.  "
    cleaned = preprocess_text(raw)
    assert cleaned == "Field Research: Software Engineering & Cybersecurity!\nPhD in AI."


def test_text_preprocessing_rejects_empty_and_oversized() -> None:
    with pytest.raises(IntelligenceError) as empty_err:
        preprocess_text("   \t\n\u200b  ")
    assert empty_err.value.code == "EMPTY_TEXT"

    with pytest.raises(IntelligenceError) as size_err:
        preprocess_text("a" * 300, max_chars=256)
    assert size_err.value.code == "INPUT_TOO_LARGE"
    assert size_err.value.status_code == 413


def test_token_aware_chunking_respects_limits_and_preserves_order() -> None:
    tok = _WhitespaceTokenizer()
    words = [f"word{i}" for i in range(520)]
    text = " ".join(words)
    chunks = chunk_text_by_tokens(
        text,
        tok,
        max_seq_length=256,
        target_chunk_tokens=100,
        overlap_tokens=20,
        max_chunks=16,
        context_prefix="Title: Distributed Systems",
    )
    assert len(chunks) > 5
    assert [c.index for c in chunks] == list(range(len(chunks)))
    for chunk in chunks:
        assert chunk.token_count <= 254
    assert chunks[1].text.startswith("Title: Distributed Systems")
    assert "word519" in chunks[-1].text


def test_token_aware_chunking_rejects_excessive_chunk_count() -> None:
    tok = _WhitespaceTokenizer()
    text = " ".join(f"w{i}" for i in range(600))
    with pytest.raises(IntelligenceError) as err:
        chunk_text_by_tokens(
            text,
            tok,
            max_seq_length=64,
            target_chunk_tokens=50,
            overlap_tokens=10,
            max_chunks=3,
        )
    assert err.value.code == "INPUT_TOO_LARGE"


def test_cosine_similarity_mathematical_cases() -> None:
    assert math.isclose(cosine_similarity([1.0, 2.0, 3.0], [1.0, 2.0, 3.0]), 1.0, rel_tol=1e-6, abs_tol=1e-6)
    assert math.isclose(cosine_similarity([1.0, 0.0, 0.0], [0.0, 1.0, 0.0]), 0.0, abs_tol=1e-6)
    assert math.isclose(cosine_similarity([1.0, -2.0, 0.5], [-1.0, 2.0, -0.5]), -1.0, rel_tol=1e-6, abs_tol=1e-6)
    assert math.isclose(cosine_similarity([2.0, 4.0, 6.0], [10.0, 20.0, 30.0]), 1.0, rel_tol=1e-6, abs_tol=1e-6)


def test_vector_validation_rejects_invalid_inputs() -> None:
    with pytest.raises(IntelligenceError) as zero_err:
        cosine_similarity([0.0, 0.0, 0.0], [1.0, 0.0, 0.0])
    assert zero_err.value.code == "INVALID_VECTOR_VALUE"

    with pytest.raises(IntelligenceError) as dim_err:
        cosine_similarity([1.0, 0.0], [1.0, 0.0, 0.0])
    assert dim_err.value.code == "INVALID_VECTOR_DIMENSION"

    with pytest.raises(IntelligenceError) as nan_err:
        validate_vector([1.0, float("nan"), 0.0])
    assert nan_err.value.code == "INVALID_VECTOR_VALUE"

    with pytest.raises(IntelligenceError) as inf_err:
        validate_vector([1.0, float("inf"), 0.0])
    assert inf_err.value.code == "INVALID_VECTOR_VALUE"


def test_vector_normalization_and_weighted_aggregation() -> None:
    normed = normalize_vector([3.0, 4.0])
    assert math.isclose(float(normed[0]), 0.6, abs_tol=1e-5)
    assert math.isclose(float(normed[1]), 0.8, abs_tol=1e-5)

    # 70% publication vector + 30% interest vector (normalized)
    agg = aggregate_vectors([[1.0, 0.0], [0.0, 1.0]], weights=[0.7, 0.3], expected_dimension=2)
    expected_norm = math.hypot(0.7, 0.3)
    assert math.isclose(agg[0], 0.7 / expected_norm, abs_tol=1e-5)
    assert math.isclose(agg[1], 0.3 / expected_norm, abs_tol=1e-5)

    with pytest.raises(IntelligenceError):
        aggregate_vectors([[1.0, 0.0], [0.0, 1.0]], weights=[-0.5, 1.0])

    with pytest.raises(IntelligenceError):
        aggregate_vectors([[1.0, 0.0], [0.0, 1.0]], weights=[0.0, 0.0])
