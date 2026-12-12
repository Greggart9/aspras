#!/usr/bin/env python3
"""Pilot multi-label classification evaluation (Semantic vs Lexical Baseline).

Separates `validation` and `held_out` splits so threshold tuning is never
performed on the held-out subset. Uses scikit-learn multi-label precision,
recall, F1, exact-match, abstention rate, and records actual local latency.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import platform
import sys
import time

from sklearn.metrics import f1_score, precision_score, recall_score
from sklearn.preprocessing import MultiLabelBinarizer

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import load_settings
from app.core.model_manager import ModelManager
from app.services.classification_service import (
    CategoryVectorCandidate,
    DEFAULT_CLASSIFICATION_THRESHOLD,
    DEFAULT_MAX_SUGGESTED_LABELS,
    classify_publication_vector,
)
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService


def build_category_text(cat: dict[str, object]) -> str:
    parts = [f"Research area: {cat['name']}."]
    if cat.get("description"):
        parts.append(f"Description: {cat['description']}")
    aliases = cat.get("aliases") or []
    if aliases:
        parts.append(f"Related topics: {', '.join(str(a) for a in aliases)}.")
    return "\n".join(parts)


def lexical_baseline_classify(
    title: str,
    abstract: str,
    taxonomy: list[dict[str, object]],
    *,
    max_labels: int = DEFAULT_MAX_SUGGESTED_LABELS,
) -> list[str]:
    """Honest deterministic baseline matching category names and aliases."""
    haystack = f"{title} {abstract}".lower()
    scored: list[tuple[str, int]] = []
    for cat in taxonomy:
        slug = str(cat["slug"])
        terms = [str(cat["name"]).lower(), *[str(a).lower() for a in (cat.get("aliases") or [])]]
        hits = sum(1 for term in terms if term and term in haystack)
        if hits > 0:
            scored.append((slug, hits))
    scored.sort(key=lambda item: (-item[1], item[0]))
    return [slug for slug, _ in scored[:max_labels]]


def compute_metrics(
    y_true_labels: list[list[str]],
    y_pred_labels: list[list[str]],
    all_classes: list[str],
) -> dict[str, object]:
    mlb = MultiLabelBinarizer(classes=all_classes)
    y_true = mlb.fit_transform(y_true_labels)
    y_pred = mlb.transform(y_pred_labels)

    exact = sum(1 for t, p in zip(y_true_labels, y_pred_labels) if set(t) == set(p))
    abstentions = sum(1 for p in y_pred_labels if len(p) == 0)
    avg_labels = sum(len(p) for p in y_pred_labels) / max(1, len(y_pred_labels))

    return {
        "microPrecision": round(float(precision_score(y_true, y_pred, average="micro", zero_division=0)), 4),
        "microRecall": round(float(recall_score(y_true, y_pred, average="micro", zero_division=0)), 4),
        "microF1": round(float(f1_score(y_true, y_pred, average="micro", zero_division=0)), 4),
        "macroPrecision": round(float(precision_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macroRecall": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "macroF1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "exactMatchRatio": round(exact / max(1, len(y_true_labels)), 4),
        "abstentionRate": round(abstentions / max(1, len(y_pred_labels)), 4),
        "avgSuggestedLabels": round(avg_labels, 2),
    }


def main() -> int:
    dataset_path = Path(__file__).resolve().parent / "dataset.json"
    data = json.loads(dataset_path.read_text(encoding="utf-8"))
    taxonomy = data["taxonomy"]
    examples = data["examples"]
    all_classes = [c["slug"] for c in taxonomy]

    settings = load_settings()
    manager = ModelManager(settings)
    embedding_service = EmbeddingService(manager, settings)
    meta = manager.ensure_loaded()

    # 1. Embed taxonomy categories
    t0 = time.perf_counter()
    cat_res = embedding_service.generate_embeddings(
        [EmbeddingInputItem(id=c["slug"], text=build_category_text(c)) for c in taxonomy]
    )
    cat_embed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    cat_candidates = [
        CategoryVectorCandidate(area_id=item.id, vector=item.embedding)
        for item in cat_res.items
    ]

    # 2. Embed pilot publications
    t1 = time.perf_counter()
    pub_res = embedding_service.generate_embeddings(
        [
            EmbeddingInputItem(
                id=ex["id"],
                text=f"Title: {ex['title']}\nAbstract: {ex['abstract']}",
                context_prefix=f"Title: {ex['title']}",
            )
            for ex in examples
        ]
    )
    pub_embed_ms = round((time.perf_counter() - t1) * 1000.0, 2)
    pub_vecs = {item.id: item.embedding for item in pub_res.items}

    # 3. Sweep candidate thresholds STRICTLY on the validation split (never on held_out)
    max_labels = DEFAULT_MAX_SUGGESTED_LABELS
    val_examples = [ex for ex in examples if ex["split"] == "validation"]
    candidate_thresholds = [0.25, 0.30, 0.32, 0.35, 0.40, DEFAULT_CLASSIFICATION_THRESHOLD]
    validation_sweep: list[dict[str, object]] = []
    best_threshold = DEFAULT_CLASSIFICATION_THRESHOLD
    best_key = (-1.0, -1.0)

    for cand_t in candidate_thresholds:
        preds = [
            [
                s.area_id
                for s in classify_publication_vector(
                    pub_vecs[ex["id"]],
                    cat_candidates,
                    expected_dimension=meta.dimension,
                    threshold=cand_t,
                    max_labels=max_labels,
                ).suggestions
            ]
            for ex in val_examples
        ]
        m = compute_metrics([ex["expectedLabels"] for ex in val_examples], preds, all_classes)
        validation_sweep.append({"threshold": cand_t, "metrics": m})
        score_key = (float(m["microF1"]), float(m["microPrecision"]))
        if score_key > best_key:
            best_key = score_key
            best_threshold = cand_t

    # 4. Evaluate once on both splits at the validation-selected threshold
    threshold = best_threshold
    per_example: list[dict[str, object]] = []
    classify_times_ms: list[float] = []

    for ex in examples:
        tc = time.perf_counter()
        result = classify_publication_vector(
            pub_vecs[ex["id"]],
            cat_candidates,
            expected_dimension=meta.dimension,
            threshold=threshold,
            max_labels=max_labels,
        )
        classify_times_ms.append((time.perf_counter() - tc) * 1000.0)
        semantic_labels = [s.area_id for s in result.suggestions]
        lexical_labels = lexical_baseline_classify(
            ex["title"], ex["abstract"], taxonomy, max_labels=max_labels
        )
        per_example.append(
            {
                "id": ex["id"],
                "split": ex["split"],
                "expected": ex["expectedLabels"],
                "semanticPredicted": semantic_labels,
                "semanticScores": [
                    {"area": s.area_id, "similarity": s.similarity_score}
                    for s in result.suggestions
                ],
                "lexicalBaselinePredicted": lexical_labels,
            }
        )

    held_out = [row for row in per_example if row["split"] == "held_out"]
    validation = [row for row in per_example if row["split"] == "validation"]

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "datasetVersion": data["datasetVersion"],
        "scopeNote": "Pilot evaluation on fictional data; formal evaluation belongs to Phase 18.",
        "environment": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": platform.python_version(),
        },
        "model": {
            "id": meta.id,
            "revision": meta.revision,
            "dimension": meta.dimension,
            "device": meta.device,
        },
        "configuration": {
            "taxonomyCount": len(taxonomy),
            "initialProvisionalThreshold": DEFAULT_CLASSIFICATION_THRESHOLD,
            "validationSelectedThreshold": threshold,
            "maxLabels": max_labels,
        },
        "validationThresholdSweep": validation_sweep,
        "timings": {
            "categoryEmbeddingMs": cat_embed_ms,
            "publicationBatchEmbeddingMs": pub_embed_ms,
            "avgClassifyLatencyMs": round(sum(classify_times_ms) / len(classify_times_ms), 3),
        },
        "validationMetrics": {
            "count": len(validation),
            "semantic": compute_metrics(
                [r["expected"] for r in validation],  # type: ignore[misc]
                [r["semanticPredicted"] for r in validation],  # type: ignore[misc]
                all_classes,
            ),
            "lexicalBaseline": compute_metrics(
                [r["expected"] for r in validation],  # type: ignore[misc]
                [r["lexicalBaselinePredicted"] for r in validation],  # type: ignore[misc]
                all_classes,
            ),
        },
        "heldOutMetrics": {
            "count": len(held_out),
            "semantic": compute_metrics(
                [r["expected"] for r in held_out],  # type: ignore[misc]
                [r["semanticPredicted"] for r in held_out],  # type: ignore[misc]
                all_classes,
            ),
            "lexicalBaseline": compute_metrics(
                [r["expected"] for r in held_out],  # type: ignore[misc]
                [r["lexicalBaselinePredicted"] for r in held_out],  # type: ignore[misc]
                all_classes,
            ),
        },
        "examples": per_example,
    }

    results_dir = Path(__file__).resolve().parent / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    (results_dir / "latest-classification-eval.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, indent=2))
    manager.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
