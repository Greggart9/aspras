from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Sequence

import numpy as np


def mean_pool_and_normalize(
    token_embeddings: np.ndarray,
    attention_mask: np.ndarray,
    *,
    normalize: bool = True,
) -> np.ndarray:
    """Mean-pool token representations masked by attention_mask, then L2-normalize."""
    embeddings = np.asarray(token_embeddings, dtype=np.float32)
    mask = np.asarray(attention_mask, dtype=np.float32)
    if embeddings.ndim == 2:
        # Already pooled output (batch, hidden)
        pooled = embeddings
    else:
        expanded_mask = np.expand_dims(mask, axis=-1)
        summed = np.sum(embeddings * expanded_mask, axis=1)
        counts = np.clip(np.sum(expanded_mask, axis=1), a_min=1e-9, a_max=None)
        pooled = summed / counts

    if not normalize:
        return pooled.astype(np.float32)

    norms = np.linalg.norm(pooled, axis=1, keepdims=True)
    norms = np.clip(norms, a_min=1e-12, a_max=None)
    return (pooled / norms).astype(np.float32)


class OnnxTokenizerAdapter:
    """Adapter exposing the subset of HF Transformers tokenizer methods used by text_chunker."""

    def __init__(self, tokenizer: Any) -> None:
        # Ensure chunking sees full token sequences without truncation or batch padding
        if hasattr(tokenizer, "no_truncation"):
            tokenizer.no_truncation()
        if hasattr(tokenizer, "no_padding"):
            tokenizer.no_padding()
        self._tokenizer = tokenizer

    def encode(self, text: str, add_special_tokens: bool = False) -> list[int]:
        encoded = self._tokenizer.encode(text, add_special_tokens=add_special_tokens)
        return list(encoded.ids)

    def decode(self, token_ids: list[int], skip_special_tokens: bool = True) -> str:
        return str(self._tokenizer.decode(list(token_ids), skip_special_tokens=skip_special_tokens))

    def num_special_tokens_to_add(self, pair: bool = False) -> int:
        return 3 if pair else 2


def _read_json_if_exists(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        loaded = json.loads(path.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, dict) else {}
    except Exception:
        return {}


class OnnxSentenceModel:
    """Lightweight CPU ONNX Runtime sentence-embedding model (mean pooling + L2 norm)."""

    def __init__(self, snapshot_path: Path, *, onnx_file: str = "onnx/model.onnx") -> None:
        import onnxruntime as ort  # type: ignore
        from tokenizers import Tokenizer  # type: ignore

        model_path = snapshot_path / onnx_file
        if not model_path.is_file():
            raise FileNotFoundError(f"ONNX model artifact not found at {model_path}")

        tokenizer_path = snapshot_path / "tokenizer.json"
        if not tokenizer_path.is_file():
            raise FileNotFoundError(f"Tokenizer artifact not found at {tokenizer_path}")

        config_json = _read_json_if_exists(snapshot_path / "config.json")
        sbert_json = _read_json_if_exists(snapshot_path / "sentence_bert_config.json")

        self._dimension = int(config_json.get("hidden_size") or 384)
        max_pos = int(config_json.get("max_position_embeddings") or 256)
        self.max_seq_length = int(sbert_json.get("max_seq_length") or min(max_pos, 256))

        tok_config = _read_json_if_exists(snapshot_path / "tokenizer_config.json")
        pad_token = str(tok_config.get("pad_token") or "[PAD]")
        pad_id = int(config_json.get("pad_token_id") or 0)

        chunk_tok = Tokenizer.from_file(str(tokenizer_path))
        self.tokenizer = OnnxTokenizerAdapter(chunk_tok)

        encode_tok = Tokenizer.from_file(str(tokenizer_path))
        tok_pad_id = encode_tok.token_to_id(pad_token)
        if tok_pad_id is not None:
            pad_id = int(tok_pad_id)
        encode_tok.enable_truncation(max_length=self.max_seq_length)
        encode_tok.enable_padding(pad_id=pad_id, pad_token=pad_token)
        self._encode_tokenizer = encode_tok

        session_options = ort.SessionOptions()
        session_options.intra_op_num_threads = 2
        session_options.inter_op_num_threads = 1
        session_options.enable_mem_pattern = True

        self._session = ort.InferenceSession(
            str(model_path),
            sess_options=session_options,
            providers=["CPUExecutionProvider"],
        )
        self._input_names = {item.name for item in self._session.get_inputs()}

    def get_sentence_embedding_dimension(self) -> int:
        return self._dimension

    def encode(
        self,
        texts: Sequence[str],
        *,
        batch_size: int = 8,
        show_progress_bar: bool = False,
        convert_to_numpy: bool = True,
        normalize_embeddings: bool = True,
    ) -> np.ndarray:
        del show_progress_bar, convert_to_numpy
        text_list = [str(item) for item in texts]
        if not text_list:
            return np.zeros((0, self._dimension), dtype=np.float32)

        effective_batch = max(1, int(batch_size))
        outputs: list[np.ndarray] = []

        for start in range(0, len(text_list), effective_batch):
            batch_texts = text_list[start : start + effective_batch]
            encodings = self._encode_tokenizer.encode_batch(batch_texts, add_special_tokens=True)

            input_ids = np.asarray([enc.ids for enc in encodings], dtype=np.int64)
            attention_mask = np.asarray([enc.attention_mask for enc in encodings], dtype=np.int64)

            feeds: dict[str, np.ndarray] = {
                "input_ids": input_ids,
                "attention_mask": attention_mask,
            }
            if "token_type_ids" in self._input_names:
                feeds["token_type_ids"] = np.asarray(
                    [enc.type_ids for enc in encodings],
                    dtype=np.int64,
                )

            raw_outputs = self._session.run(None, feeds)
            pooled = mean_pool_and_normalize(
                np.asarray(raw_outputs[0], dtype=np.float32),
                attention_mask,
                normalize=normalize_embeddings,
            )
            outputs.append(pooled)

        return np.vstack(outputs).astype(np.float32)
