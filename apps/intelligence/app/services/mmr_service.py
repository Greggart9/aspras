from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence
import numpy as np

from app.services.similarity_service import cosine_similarity, normalize_vector
from app.utils.errors import IntelligenceError


@dataclass(frozen=True)
class MmrCandidate:
    id: str
    vector: Sequence[float]


@dataclass(frozen=True)
class MmrSelectedItem:
    id: str
    document_similarity: float
    mmr_score: float
    rank: int


def select_diverse_mmr(
    document_vector: Sequence[float],
    candidates: Sequence[MmrCandidate],
    *,
    expected_dimension: int,
    top_k: int = 8,
    lambda_param: float = 0.7,
) -> list[MmrSelectedItem]:
    """Select up to `top_k` candidates using Maximal Marginal Relevance:

    MMR(c) = lambda * sim(c, doc) - (1 - lambda) * max_{s in selected} sim(c, s)

    - lambda = 1.0: pure document relevance ranking.
    - lambda = 0.7: default relevance-prioritized diversification.
    """
    if not (0.0 <= lambda_param <= 1.0):
        raise IntelligenceError(
            status_code=400,
            code="INVALID_CLASSIFICATION_CONFIG",
            message="MMR lambdaParam must be between 0.0 and 1.0.",
        )

    if top_k < 1 or top_k > 32:
        raise IntelligenceError(
            status_code=400,
            code="INVALID_CLASSIFICATION_CONFIG",
            message="topK must be between 1 and 32.",
        )

    if not candidates:
        return []

    doc_vec = normalize_vector(
        document_vector,
        expected_dimension=expected_dimension,
        field_name="documentVector",
    )

    cand_vecs: list[np.ndarray] = []
    doc_sims: list[float] = []
    for idx, cand in enumerate(candidates):
        vec = normalize_vector(
            cand.vector,
            expected_dimension=expected_dimension,
            field_name=f"candidates[{idx}]",
        )
        cand_vecs.append(vec)
        doc_sims.append(cosine_similarity(vec, doc_vec, expected_dimension=expected_dimension))

    limit = min(top_k, len(candidates))
    remaining: list[int] = list(range(len(candidates)))
    selected_indices: list[int] = []
    selected_items: list[MmrSelectedItem] = []

    # First selection is strictly highest document relevance (deterministic tie-break by candidate id)
    first_idx = min(remaining, key=lambda idx: (-doc_sims[idx], candidates[idx].id))
    selected_indices.append(first_idx)
    remaining.remove(first_idx)
    selected_items.append(
        MmrSelectedItem(
            id=candidates[first_idx].id,
            document_similarity=round(doc_sims[first_idx], 6),
            mmr_score=round(doc_sims[first_idx], 6),
            rank=1,
        )
    )

    while len(selected_indices) < limit and remaining:
        best_idx = remaining[0]
        best_mmr = -1e9
        for idx in remaining:
            max_sim_to_selected = max(
                float(np.dot(cand_vecs[idx], cand_vecs[sel_idx]))
                for sel_idx in selected_indices
            )
            mmr_val = (lambda_param * doc_sims[idx]) - ((1.0 - lambda_param) * max_sim_to_selected)
            if (mmr_val > best_mmr + 1e-12) or (
                abs(mmr_val - best_mmr) <= 1e-12
                and (
                    doc_sims[idx] > doc_sims[best_idx] + 1e-12
                    or (
                        abs(doc_sims[idx] - doc_sims[best_idx]) <= 1e-12
                        and candidates[idx].id < candidates[best_idx].id
                    )
                )
            ):
                best_mmr = mmr_val
                best_idx = idx

        selected_indices.append(best_idx)
        remaining.remove(best_idx)
        selected_items.append(
            MmrSelectedItem(
                id=candidates[best_idx].id,
                document_similarity=round(doc_sims[best_idx], 6),
                mmr_score=round(best_mmr, 6),
                rank=len(selected_items) + 1,
            )
        )

    return selected_items
