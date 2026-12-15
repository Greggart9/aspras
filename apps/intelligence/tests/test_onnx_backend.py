from __future__ import annotations

from dataclasses import dataclass
from types import SimpleNamespace
import numpy as np
import pytest

from app.core.config import load_settings
from app.core.model_manager import resolve_device, resolve_runtime
from app.core.onnx_backend import OnnxTokenizerAdapter, mean_pool_and_normalize
from app.services.text_chunker import chunk_text_by_tokens


def test_mean_pool_and_normalize_masks_padding_and_unit_normalizes() -> None:
    token_embeddings = np.array(
        [
            [
                [3.0, 0.0, 0.0],
                [1.0, 4.0, 0.0],
                [999.0, 999.0, 999.0],
            ]
        ],
        dtype=np.float32,
    )
    attention_mask = np.array([[1, 1, 0]], dtype=np.int64)

    pooled = mean_pool_and_normalize(token_embeddings, attention_mask, normalize=True)
    # Mean of first 2 tokens = [2.0, 2.0, 0.0] -> unit norm [1/sqrt(2), 1/sqrt(2), 0]
    expected = np.array([[1.0 / np.sqrt(2.0), 1.0 / np.sqrt(2.0), 0.0]], dtype=np.float32)

    assert pooled.shape == (1, 3)
    assert np.allclose(pooled, expected, atol=1e-6)
    assert abs(float(np.linalg.norm(pooled[0])) - 1.0) < 1e-6


def test_resolve_runtime_and_device_for_onnx() -> None:
    assert resolve_runtime("onnx") == "onnx"
    assert resolve_runtime("sentence_transformers") == "sentence_transformers"
    assert resolve_runtime("auto") in {"sentence_transformers", "onnx"}
    assert resolve_device("mps", runtime="onnx") == "cpu"


def test_load_settings_validates_runtime(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("INTELLIGENCE_RUNTIME", "onnx")
    monkeypatch.setenv("INTELLIGENCE_ONNX_FILE", "onnx/model_O1.onnx")
    cfg = load_settings()
    assert cfg.runtime == "onnx"
    assert cfg.onnx_file == "onnx/model_O1.onnx"

    monkeypatch.setenv("INTELLIGENCE_RUNTIME", "invalid_backend")
    with pytest.raises(ValueError, match="INTELLIGENCE_RUNTIME"):
        load_settings()


@dataclass
class _FakeEncoding:
    ids: list[int]


class _FakeRawTokenizer:
    def __init__(self) -> None:
        self.truncation_cleared = False
        self.padding_cleared = False

    def no_truncation(self) -> None:
        self.truncation_cleared = True

    def no_padding(self) -> None:
        self.padding_cleared = True

    def encode(self, text: str, add_special_tokens: bool = False) -> _FakeEncoding:
        del add_special_tokens
        words = [w for w in text.strip().split() if w]
        return _FakeEncoding(ids=[idx + 1 for idx, _ in enumerate(words)])

    def decode(self, token_ids: list[int], skip_special_tokens: bool = True) -> str:
        del skip_special_tokens
        return " ".join(f"tok{tid}" for tid in token_ids)


def test_onnx_tokenizer_adapter_works_with_text_chunker() -> None:
    raw = _FakeRawTokenizer()
    adapter = OnnxTokenizerAdapter(raw)
    assert raw.truncation_cleared is True
    assert raw.padding_cleared is True
    assert adapter.num_special_tokens_to_add(pair=False) == 2

    long_text = " ".join(f"word{i}" for i in range(60))
    chunks = chunk_text_by_tokens(
        long_text,
        adapter,
        max_seq_length=32,
        target_chunk_tokens=20,
        overlap_tokens=4,
    )
    assert len(chunks) >= 3
    assert all(chunk.token_count <= 30 for chunk in chunks)
