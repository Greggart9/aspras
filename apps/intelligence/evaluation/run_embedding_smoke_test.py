#!/usr/bin/env python3
"""Reproducible semantic smoke-test and local latency measurement runner.

This is a small sanity check verifying genuine pretrained embedding behavior
across academic domains. It is NOT a formal retrieval evaluation (Phase 18).
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import platform
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import load_settings
from app.core.model_manager import ModelManager
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService
from app.services.similarity_service import cosine_similarity


def main() -> int:
    settings = load_settings()
    manager = ModelManager(settings)
    service = EmbeddingService(manager, settings)

    cases_path = ROOT / "evaluation" / "smoke-cases.json"
    cases = json.loads(cases_path.read_text(encoding="utf-8"))

    # Cold load timing
    load_started = time.perf_counter()
    meta = manager.ensure_loaded()
    model_load_ms = round((time.perf_counter() - load_started) * 1000.0, 2)

    # Single short-text inference timing (cold vs warm)
    cold_single_start = time.perf_counter()
    service.generate_embeddings([EmbeddingInputItem(id="cold", text=cases[0]["anchor"])])
    cold_single_ms = round((time.perf_counter() - cold_single_start) * 1000.0, 2)

    warm_times: list[float] = []
    for idx in range(5):
        t0 = time.perf_counter()
        service.generate_embeddings([EmbeddingInputItem(id=f"warm-{idx}", text=cases[0]["anchor"])])
        warm_times.append((time.perf_counter() - t0) * 1000.0)
    warm_single_avg_ms = round(sum(warm_times) / len(warm_times), 2)

    # Long-text chunked inference timing (~480 words -> multiple 220-token chunks)
    long_text = " ".join(
        [
            "Title: Reliable Distributed Systems for University Academic Profiling.",
            "Abstract:",
            " ".join(
                [
                    "Modern academic information systems coordinate institutional staff profiles, "
                    "teaching qualifications, curriculum stewardship, and verified scholarly publications "
                    "across multidisciplinary faculties using reproducible data models and secure APIs."
                ]
                * 14
            ),
        ]
    )
    long_start = time.perf_counter()
    long_res = service.generate_embeddings(
        [
            EmbeddingInputItem(
                id="long-doc",
                text=long_text,
                context_prefix="Title: Reliable Distributed Systems for University Academic Profiling.",
            )
        ]
    )
    long_text_ms = round((time.perf_counter() - long_start) * 1000.0, 2)

    # Evaluate smoke cases in bounded batches
    all_inputs: list[EmbeddingInputItem] = []
    for case in cases:
        cid = case["id"]
        all_inputs.append(EmbeddingInputItem(id=f"{cid}:anchor", text=case["anchor"]))
        all_inputs.append(EmbeddingInputItem(id=f"{cid}:related", text=case["related"]))
        all_inputs.append(EmbeddingInputItem(id=f"{cid}:unrelated", text=case["unrelated"]))

    vectors_by_id: dict[str, list[float]] = {}
    batch_latencies_ms: list[float] = []
    batch_limit = min(settings.max_batch_items, 12)
    for start in range(0, len(all_inputs), batch_limit):
        chunk = all_inputs[start : start + batch_limit]
        t0 = time.perf_counter()
        res = service.generate_embeddings(chunk)
        batch_latencies_ms.append(round((time.perf_counter() - t0) * 1000.0, 2))
        for item in res.items:
            vectors_by_id[item.id] = item.embedding

    case_results: list[dict[str, object]] = []
    passed_count = 0
    for case in cases:
        cid = case["id"]
        sim_related = cosine_similarity(
            vectors_by_id[f"{cid}:anchor"],
            vectors_by_id[f"{cid}:related"],
            expected_dimension=meta.dimension,
        )
        sim_unrelated = cosine_similarity(
            vectors_by_id[f"{cid}:anchor"],
            vectors_by_id[f"{cid}:unrelated"],
            expected_dimension=meta.dimension,
        )
        passed = sim_related > sim_unrelated
        if passed:
            passed_count += 1
        case_results.append(
            {
                "id": cid,
                "domain": case["domain"],
                "expectedRelationship": case["expectedRelationship"],
                "relatedSimilarity": round(sim_related, 4),
                "unrelatedSimilarity": round(sim_unrelated, 4),
                "margin": round(sim_related - sim_unrelated, 4),
                "passed": passed,
            }
        )

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "environment": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": platform.python_version(),
        },
        "model": {
            "id": meta.id,
            "revision": meta.revision,
            "dimension": meta.dimension,
            "maxSeqLength": meta.max_seq_length,
            "device": meta.device,
            "normalized": meta.normalized,
            "preprocessingVersion": meta.preprocessing_version,
            "representationVersion": meta.representation_version,
        },
        "timings": {
            "modelLoadMs": model_load_ms,
            "coldSingleShortTextMs": cold_single_ms,
            "warmSingleShortTextAvgMs": warm_single_avg_ms,
            "warmRepetitions": len(warm_times),
            "longTextMs": long_text_ms,
            "longTextChars": len(long_text),
            "longTextChunks": long_res.items[0].chunk_count,
            "batchSizes": [min(batch_limit, len(all_inputs) - i) for i in range(0, len(all_inputs), batch_limit)],
            "batchLatenciesMs": batch_latencies_ms,
        },
        "summary": {
            "totalCases": len(case_results),
            "passedCases": passed_count,
            "allPassed": passed_count == len(case_results),
        },
        "cases": case_results,
    }

    results_dir = ROOT / "evaluation" / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    report_path = results_dir / "latest-smoke-report.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print(json.dumps(report, indent=2))
    manager.shutdown()
    return 0 if report["summary"]["allPassed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
