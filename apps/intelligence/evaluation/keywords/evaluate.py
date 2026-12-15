#!/usr/bin/env python3
"""Pilot keyword extraction comparison: TF-IDF vs Embedding Relevance vs Embedding+MMR."""
from __future__ import annotations

from datetime import datetime, timezone
import csv
import json
from pathlib import Path
import platform
import sys
import time

from sklearn.feature_extraction.text import TfidfVectorizer

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import load_settings
from app.core.model_manager import ModelManager
from app.services.embedding_service import EmbeddingService
from app.services.keyword_candidates import extract_keyword_candidates, normalize_keyword_phrase
from app.services.keyword_extraction_service import KeywordExtractionService


def tfidf_baseline(corpus_docs: list[str], doc_index: int, allowed_norms: set[str], top_k: int) -> list[str]:
    vec = TfidfVectorizer(ngram_range=(1, 3), lowercase=True, stop_words="english")
    matrix = vec.fit_transform(corpus_docs)
    terms = vec.get_feature_names_out()
    row = matrix[doc_index].toarray()[0]
    scored = [
        (str(terms[i]), float(row[i]))
        for i in range(len(terms))
        if row[i] > 0 and normalize_keyword_phrase(str(terms[i])) in allowed_norms
    ]
    scored.sort(key=lambda pair: (-pair[1], pair[0]))
    return [pair[0] for pair in scored[:top_k]]


def score_keywords(predicted: list[str], reference: list[str], source_text: str) -> dict[str, float]:
    pred_norm = [normalize_keyword_phrase(p) for p in predicted]
    ref_norm = {normalize_keyword_phrase(r) for r in reference}
    pred_set = set(pred_norm)
    hits = len(pred_set & ref_norm)
    prec = hits / max(1, len(pred_set))
    rec = hits / max(1, len(ref_norm))
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0

    # Soft token-level F1 captures valid partial paraphrases vs exact phrase matching
    pred_tokens = {tok for p in pred_norm for tok in p.split() if len(tok) > 2}
    ref_tokens = {tok for r in ref_norm for tok in r.split() if len(tok) > 2}
    tok_hits = len(pred_tokens & ref_tokens)
    tok_prec = tok_hits / max(1, len(pred_tokens))
    tok_rec = tok_hits / max(1, len(ref_tokens))
    token_f1 = (2 * tok_prec * tok_rec / (tok_prec + tok_rec)) if (tok_prec + tok_rec) > 0 else 0.0

    # Pairwise Jaccard redundancy among predicted keyword token sets (lower = more diverse)
    pair_jaccards: list[float] = []
    token_sets = [set(p.split()) for p in pred_norm]
    for i in range(len(token_sets)):
        for j in range(i + 1, len(token_sets)):
            union = token_sets[i] | token_sets[j]
            pair_jaccards.append((len(token_sets[i] & token_sets[j]) / len(union)) if union else 0.0)
    lexical_redundancy = sum(pair_jaccards) / len(pair_jaccards) if pair_jaccards else 0.0
    lexical_diversity = 1.0 - lexical_redundancy

    source_lower = " ".join(source_text.lower().split())
    grounded = sum(1 for p in pred_norm if p in source_lower) / max(1, len(pred_norm))
    dup_rate = 1.0 - (len(pred_set) / max(1, len(pred_norm)))
    return {
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
        "tokenPrecision": round(tok_prec, 4),
        "tokenRecall": round(tok_rec, 4),
        "tokenSoftF1": round(token_f1, 4),
        "lexicalRedundancy": round(lexical_redundancy, 4),
        "lexicalDiversity": round(lexical_diversity, 4),
        "sourceGroundedRate": round(grounded, 4),
        "duplicateRate": round(dup_rate, 4),
    }


def main() -> int:
    dataset_path = Path(__file__).resolve().parent / "dataset.json"
    data = json.loads(dataset_path.read_text(encoding="utf-8"))
    examples = data["examples"]
    corpus = [f"{ex['title']}. {ex['abstract']}" for ex in examples]
    top_k = 6

    settings = load_settings()
    manager = ModelManager(settings)
    emb_service = EmbeddingService(manager, settings)
    kw_service = KeywordExtractionService(manager, emb_service)
    meta = manager.ensure_loaded()

    per_example = []
    agg = {
        "tfidf": [],
        "embeddingOnly": [],
        "embeddingMmr": [],
    }
    timings_ms = {"embeddingOnly": [], "embeddingMmr": []}

    for idx, ex in enumerate(examples):
        candidates = extract_keyword_candidates(ex["title"], ex["abstract"], max_candidates=48)
        allowed = {c.normalized_phrase for c in candidates}
        tfidf_kws = tfidf_baseline(corpus, idx, allowed, top_k)

        t0 = time.perf_counter()
        no_mmr = kw_service.extract_keywords(
            ex["title"], ex["abstract"], max_keywords=top_k, use_mmr=False
        )
        timings_ms["embeddingOnly"].append((time.perf_counter() - t0) * 1000.0)

        t1 = time.perf_counter()
        with_mmr = kw_service.extract_keywords(
            ex["title"], ex["abstract"], max_keywords=top_k, use_mmr=True, mmr_lambda=0.7
        )
        timings_ms["embeddingMmr"].append((time.perf_counter() - t1) * 1000.0)

        source_text = corpus[idx]
        m_tfidf = score_keywords(tfidf_kws, ex["referenceKeywords"], source_text)
        m_emb = score_keywords([k.phrase for k in no_mmr.keywords], ex["referenceKeywords"], source_text)
        m_mmr = score_keywords([k.phrase for k in with_mmr.keywords], ex["referenceKeywords"], source_text)

        agg["tfidf"].append(m_tfidf)
        agg["embeddingOnly"].append(m_emb)
        agg["embeddingMmr"].append(m_mmr)

        per_example.append(
            {
                "id": ex["id"],
                "reference": ex["referenceKeywords"],
                "tfidf": tfidf_kws,
                "embeddingOnly": [k.phrase for k in no_mmr.keywords],
                "embeddingMmr": [
                    {"phrase": k.phrase, "relevance": k.relevance_score}
                    for k in with_mmr.keywords
                ],
                "metrics": {
                    "tfidf": m_tfidf,
                    "embeddingOnly": m_emb,
                    "embeddingMmr": m_mmr,
                },
            }
        )

    def _avg(rows: list[dict[str, float]]) -> dict[str, float]:
        keys = rows[0].keys()
        return {k: round(sum(r[k] for r in rows) / len(rows), 4) for k in keys}

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "datasetVersion": data["datasetVersion"],
        "scopeNote": "Synthetic/fictional keyword extraction benchmark (Phase 18). Candidate filtering normalizes NFKC whitespace and deduplicates exact normalized strings; MMR reduces near-duplicate n-grams but prepositional boundary fragments can still surface in small n-gram windows.",
        "environment": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": platform.python_version(),
        },
        "model": {"id": meta.id, "revision": meta.revision, "dimension": meta.dimension, "device": meta.device},
        "configuration": {"topK": top_k, "mmrLambda": 0.7, "maxCandidates": 48},
        "timings": {
            "avgEmbeddingOnlyMs": round(sum(timings_ms["embeddingOnly"]) / len(timings_ms["embeddingOnly"]), 2),
            "avgEmbeddingMmrMs": round(sum(timings_ms["embeddingMmr"]) / len(timings_ms["embeddingMmr"]), 2),
        },
        "summary": {
            "tfidf": _avg(agg["tfidf"]),
            "embeddingOnly": _avg(agg["embeddingOnly"]),
            "embeddingMmr": _avg(agg["embeddingMmr"]),
        },
        "examples": per_example,
    }

    results_dir = Path(__file__).resolve().parent / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(report, indent=2) + "\n"
    (results_dir / "latest-keywords-eval.json").write_text(payload, encoding="utf-8")
    (results_dir / "phase18-keywords-results.json").write_text(payload, encoding="utf-8")

    with (results_dir / "phase18-keywords-summary.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow([
            "method", "precision", "recall", "f1",
            "tokenPrecision", "tokenRecall", "tokenSoftF1",
            "lexicalRedundancy", "lexicalDiversity", "sourceGroundedRate", "duplicateRate",
        ])
        for m_name in ("tfidf", "embeddingOnly", "embeddingMmr"):
            row = report["summary"][m_name]
            writer.writerow([
                m_name, row["precision"], row["recall"], row["f1"],
                row["tokenPrecision"], row["tokenRecall"], row["tokenSoftF1"],
                row["lexicalRedundancy"], row["lexicalDiversity"],
                row["sourceGroundedRate"], row["duplicateRate"],
            ])

    print(payload)
    manager.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
