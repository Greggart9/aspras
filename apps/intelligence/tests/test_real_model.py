from __future__ import annotations

import math
import os
import re
from dataclasses import replace
import pytest
import numpy as np

from app.core.config import load_settings
from app.core.model_manager import ModelManager
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService
from app.services.similarity_service import cosine_similarity

SKIP_MODEL = os.getenv("ASPRAS_SKIP_MODEL_TESTS") == "1"


@pytest.mark.skipif(SKIP_MODEL, reason="ASPRAS_SKIP_MODEL_TESTS=1")
def test_real_pretrained_model_inference_chunking_and_semantic_ordering() -> None:
    settings = replace(load_settings(), model_revision="main")
    manager = ModelManager(settings)
    service = EmbeddingService(manager, settings)

    try:
        meta = manager.ensure_loaded()
        assert meta.id == "sentence-transformers/all-MiniLM-L6-v2"
        assert meta.dimension == 384
        assert re.fullmatch(r"[0-9a-f]{40}", meta.revision)
        assert meta.max_seq_length >= 128

        # Short batch inference + correspondence
        batch = service.generate_embeddings(
            [
                EmbeddingInputItem(
                    id="anchor",
                    text="Secure mobile banking application development and vulnerability analysis.",
                ),
                EmbeddingInputItem(
                    id="related",
                    text="Protecting financial transactions and customer data in mobile software.",
                ),
                EmbeddingInputItem(
                    id="unrelated",
                    text="Cultivation techniques for improving agricultural crop yield.",
                ),
            ]
        )
        assert [i.id for i in batch.items] == ["anchor", "related", "unrelated"]

        vecs = {}
        for item in batch.items:
            arr = np.asarray(item.embedding, dtype=np.float32)
            assert arr.shape == (384,)
            assert np.all(np.isfinite(arr))
            assert math.isclose(float(np.linalg.norm(arr)), 1.0, abs_tol=1e-3)
            vecs[item.id] = item.embedding

        sim_related = cosine_similarity(vecs["anchor"], vecs["related"], expected_dimension=384)
        sim_unrelated = cosine_similarity(vecs["anchor"], vecs["unrelated"], expected_dimension=384)
        assert sim_related > sim_unrelated

        # Reproducibility within tight floating-point tolerance
        repeat = service.generate_embeddings(
            [
                EmbeddingInputItem(
                    id="anchor-repeat",
                    text="  Secure mobile banking application development and vulnerability analysis.  ",
                )
            ]
        )
        assert cosine_similarity(vecs["anchor"], repeat.items[0].embedding, expected_dimension=384) > 0.9999

        # Long text exceeding 256 word pieces must chunk without silent truncation
        long_abstract = " ".join(
            [
                "Title: Resilient Cloud Computing for Academic Research Infrastructures.",
                "Abstract:",
                " ".join(
                    [
                        "University information systems rely on reliable software engineering, "
                        "distributed systems architecture, data privacy controls, and reproducible "
                        "research metadata pipelines to support academic staff profiling."
                    ]
                    * 16
                ),
            ]
        )
        long_res = service.generate_embeddings(
            [
                EmbeddingInputItem(
                    id="long-1",
                    text=long_abstract,
                    context_prefix="Title: Resilient Cloud Computing for Academic Research Infrastructures.",
                )
            ]
        )
        assert long_res.items[0].chunk_count > 1
        assert len(long_res.items[0].embedding) == 384
        assert math.isclose(float(np.linalg.norm(long_res.items[0].embedding)), 1.0, abs_tol=1e-3)
    finally:
        manager.shutdown()
