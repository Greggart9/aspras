from __future__ import annotations

import os
import pytest
from fastapi.testclient import TestClient

from app.core.config import load_settings
from app.core.model_manager import ModelManager
from app.main import create_app
from app.services.classification_service import (
    CategoryVectorCandidate,
    classify_publication_vector,
)
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService
from app.services.keyword_candidates import extract_keyword_candidates
from app.services.keyword_extraction_service import KeywordExtractionService
from app.services.mmr_service import MmrCandidate, select_diverse_mmr
from app.utils.errors import IntelligenceError
from tests.test_api_integration import _StubModelManager, _test_settings

SKIP_MODEL = os.getenv("ASPRAS_SKIP_MODEL_TESTS") == "1"


def test_classification_unit_ranking_threshold_tiebreak_and_nomatch() -> None:
    pub = [1.0, 0.0, 0.0, 0.0]
    cats = [
        CategoryVectorCandidate(area_id="area-b", vector=[0.8, 0.6, 0.0, 0.0]),
        CategoryVectorCandidate(area_id="area-a", vector=[0.8, 0.6, 0.0, 0.0]),
        CategoryVectorCandidate(area_id="area-top", vector=[0.95, 0.31225, 0.0, 0.0]),
        CategoryVectorCandidate(area_id="area-low", vector=[0.1, 0.99498, 0.0, 0.0]),
    ]

    res = classify_publication_vector(pub, cats, expected_dimension=4, threshold=0.5, max_labels=3)
    assert res.status == "MATCHED"
    assert [s.area_id for s in res.suggestions] == ["area-top", "area-a", "area-b"]
    assert [s.rank for s in res.suggestions] == [1, 2, 3]

    # High threshold yields NO_MATCH abstention
    no_match = classify_publication_vector(pub, cats, expected_dimension=4, threshold=0.99, max_labels=3)
    assert no_match.status == "NO_MATCH"
    assert no_match.suggestions == []

    # Empty taxonomy & duplicate area IDs rejected
    with pytest.raises(IntelligenceError) as empty_err:
        classify_publication_vector(pub, [], expected_dimension=4)
    assert empty_err.value.code == "EMPTY_TAXONOMY"

    with pytest.raises(IntelligenceError) as dup_err:
        classify_publication_vector(
            pub,
            [
                CategoryVectorCandidate(area_id="dup", vector=[1.0, 0.0, 0.0, 0.0]),
                CategoryVectorCandidate(area_id="dup", vector=[0.0, 1.0, 0.0, 0.0]),
            ],
            expected_dimension=4,
        )
    assert dup_err.value.code == "INVALID_EMBEDDING_INPUT"


def test_keyword_candidates_grounding_acronyms_and_boundaries() -> None:
    title = "AI and IoT Security for Mobile Banking."
    abstract = "Uses NLP and DNA cryptography. The 2025 study evaluates mobile banking security."
    candidates = extract_keyword_candidates(title, abstract, max_candidates=40)
    norms = {c.normalized_phrase for c in candidates}

    # Meaningful short acronyms preserved
    assert "ai" in norms
    assert "iot" in norms
    assert "nlp" in norms
    assert "dna" in norms
    # Source-grounded multi-word phrase preserved; numeric-only & stopwords excluded
    assert "mobile banking" in norms
    assert "2025" not in norms
    assert "the" not in norms
    # Must NOT cross sentence boundary ("cryptography the")
    assert "cryptography the" not in norms


def test_mmr_diversification_balances_relevance_and_redundancy() -> None:
    doc = [1.0, 0.0, 0.0]
    # c1 and c2 are nearly identical (redundant), c3 is distinct yet relevant
    cands = [
        MmrCandidate(id="c1-main", vector=[0.98, 0.199, 0.0]),
        MmrCandidate(id="c2-redundant", vector=[0.975, 0.222, 0.0]),
        MmrCandidate(id="c3-diverse", vector=[0.85, 0.0, 0.527]),
    ]

    pure_rel = select_diverse_mmr(doc, cands, expected_dimension=3, top_k=2, lambda_param=1.0)
    assert [i.id for i in pure_rel] == ["c1-main", "c2-redundant"]

    diverse = select_diverse_mmr(doc, cands, expected_dimension=3, top_k=2, lambda_param=0.5)
    assert [i.id for i in diverse] == ["c1-main", "c3-diverse"]

    with pytest.raises(IntelligenceError):
        select_diverse_mmr(doc, cands, expected_dimension=3, top_k=2, lambda_param=1.5)


def test_fastapi_classification_and_keyword_endpoints() -> None:
    app = create_app(custom_settings=_test_settings(), custom_model_manager=_StubModelManager())  # type: ignore[arg-type]
    client = TestClient(app)
    headers = {"X-Internal-Secret": "test-internal-secret-value-1234"}

    # Auth required
    assert client.post("/internal/v1/classification", json={}).status_code == 401
    assert client.post("/internal/v1/keywords/extract", json={}).status_code == 401

    pub_vec = [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    cls_res = client.post(
        "/internal/v1/classification",
        headers=headers,
        json={
            "modelId": "sentence-transformers/all-MiniLM-L6-v2",
            "modelRevision": "stub-rev-0001",
            "taxonomyVersion": "tax-v1",
            "publicationVector": pub_vec,
            "categories": [
                {"areaId": "area-1", "vector": [0.9, 0.43589, 0, 0, 0, 0, 0, 0]},
                {"areaId": "area-2", "vector": [0.0, 1.0, 0, 0, 0, 0, 0, 0]},
            ],
            "threshold": 0.45,
            "maxLabels": 3,
        },
    )
    assert cls_res.status_code == 200
    body = cls_res.json()
    assert body["status"] == "MATCHED"
    assert [s["areaId"] for s in body["suggestions"]] == ["area-1"]

    # Incompatible model revision rejected with 409
    bad_rev = client.post(
        "/internal/v1/classification",
        headers=headers,
        json={
            "modelId": "sentence-transformers/all-MiniLM-L6-v2",
            "modelRevision": "wrong-rev",
            "taxonomyVersion": "tax-v1",
            "publicationVector": pub_vec,
            "categories": [{"areaId": "area-1", "vector": pub_vec}],
        },
    )
    assert bad_rev.status_code == 409

    # Keyword extraction endpoint
    kw_res = client.post(
        "/internal/v1/keywords/extract",
        headers=headers,
        json={
            "title": "Secure Mobile Banking Application Architecture",
            "abstract": "Investigates static vulnerability analysis and cryptographic controls for protecting mobile banking transactions.",
            "maxKeywords": 5,
            "useMmr": True,
            "mmrLambda": 0.7,
        },
    )
    assert kw_res.status_code == 200
    kw_body = kw_res.json()
    assert kw_body["status"] == "EXTRACTED"
    assert 1 <= len(kw_body["keywords"]) <= 5


@pytest.mark.skipif(SKIP_MODEL, reason="ASPRAS_SKIP_MODEL_TESTS=1")
def test_real_model_multilabel_classification_and_keyword_extraction() -> None:
    settings = load_settings()
    manager = ModelManager(settings)
    emb_service = EmbeddingService(manager, settings)
    kw_service = KeywordExtractionService(manager, emb_service)

    try:
        meta = manager.ensure_loaded()
        cats_input = [
            EmbeddingInputItem(
                id="cybersecurity",
                text="Research area: Cybersecurity.\nDescription: Protection of digital systems, mobile applications, networks, and cryptography against vulnerabilities and cyber threats.",
            ),
            EmbeddingInputItem(
                id="fintech",
                text="Research area: Financial Technology.\nDescription: Digital banking, mobile payments, financial fraud prevention, and credit risk systems.",
            ),
            EmbeddingInputItem(
                id="agriculture",
                text="Research area: Agricultural Science.\nDescription: Crop production, soil fertility, irrigation systems, and agronomy.",
            ),
        ]
        cat_embs = emb_service.generate_embeddings(cats_input)
        pub_text = (
            "Title: Cryptographic Protection for Mobile Banking Transactions\n"
            "Abstract: Investigates encryption protocols and vulnerability detection in mobile financial payment applications."
        )
        pub_emb = emb_service.generate_embeddings([EmbeddingInputItem(id="pub", text=pub_text)])

        cls = classify_publication_vector(
            pub_emb.items[0].embedding,
            [CategoryVectorCandidate(area_id=i.id, vector=i.embedding) for i in cat_embs.items],
            expected_dimension=meta.dimension,
            threshold=0.35,
            max_labels=3,
        )
        assert cls.status == "MATCHED"
        top_ids = [s.area_id for s in cls.suggestions]
        assert "cybersecurity" in top_ids or "fintech" in top_ids
        assert "agriculture" not in top_ids

        kws = kw_service.extract_keywords(
            "Cryptographic Protection for Mobile Banking Transactions",
            "Investigates encryption protocols and vulnerability detection in mobile financial payment applications.",
            publication_vector=pub_emb.items[0].embedding,
            max_keywords=6,
            use_mmr=True,
            mmr_lambda=0.7,
        )
        assert kws.status == "EXTRACTED"
        assert 1 <= len(kws.keywords) <= 6
        source_lower = pub_text.lower()
        for kw in kws.keywords:
            assert kw.normalized_phrase in source_lower
    finally:
        manager.shutdown()
