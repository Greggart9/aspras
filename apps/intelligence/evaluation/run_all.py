#!/usr/bin/env python3
"""Phase 18 Unified Intelligence Evaluation Runner.

Computes deterministic dataset SHA-256 manifests (`dataset-manifests.json`), runs the
pretrained Sentence Transformer smoke check plus Experiments A-D (classification,
keywords, staff-search, collaborators), and aggregates a consolidated Phase 18 summary
report (`results/phase18-summary.json`).
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import subprocess
import sys

EVAL_DIR = Path(__file__).resolve().parent
RESULTS_DIR = EVAL_DIR / "results"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build_dataset_manifest() -> dict[str, object]:
    cls_path = EVAL_DIR / "classification" / "dataset.json"
    cls_data = json.loads(cls_path.read_text(encoding="utf-8"))

    kw_path = EVAL_DIR / "keywords" / "dataset.json"
    kw_data = json.loads(kw_path.read_text(encoding="utf-8"))

    ss_profiles_path = EVAL_DIR / "staff-search" / "profiles.json"
    ss_queries_path = EVAL_DIR / "staff-search" / "queries.json"
    ss_judgments_path = EVAL_DIR / "staff-search" / "relevance-judgments.json"
    ss_profiles = json.loads(ss_profiles_path.read_text(encoding="utf-8"))
    ss_queries = json.loads(ss_queries_path.read_text(encoding="utf-8"))
    ss_judgments = json.loads(ss_judgments_path.read_text(encoding="utf-8"))

    col_subjects_path = EVAL_DIR / "collaborators" / "subjects.json"
    col_rel_path = EVAL_DIR / "collaborators" / "candidate-relevance.json"
    col_subjects = json.loads(col_subjects_path.read_text(encoding="utf-8"))
    col_rel = json.loads(col_rel_path.read_text(encoding="utf-8"))

    smoke_path = EVAL_DIR / "smoke-cases.json"
    smoke_data = json.loads(smoke_path.read_text(encoding="utf-8"))

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "provenancePolicy": (
            "All benchmark datasets listed here are deterministic, synthetic, fictional "
            "university academic-domain datasets authored for reproducible Phase 18 methodology "
            "validation. Independent human faculty/researcher ground-truth evaluation remains pending."
        ),
        "datasets": {
            "smoke": {
                "origin": "synthetic-fictional-pilot",
                "files": [
                    {"path": "smoke-cases.json", "sha256": _sha256(smoke_path), "caseCount": len(smoke_data)}
                ],
            },
            "experimentA_classification": {
                "datasetVersion": cls_data["datasetVersion"],
                "origin": "synthetic-fictional-developer-curated",
                "taxonomyCount": len(cls_data["taxonomy"]),
                "exampleCount": len(cls_data["examples"]),
                "splits": {
                    "validation": sum(1 for e in cls_data["examples"] if e["split"] == "validation"),
                    "held_out": sum(1 for e in cls_data["examples"] if e["split"] == "held_out"),
                },
                "files": [{"path": "classification/dataset.json", "sha256": _sha256(cls_path)}],
            },
            "experimentB_keywords": {
                "datasetVersion": kw_data["datasetVersion"],
                "origin": "synthetic-fictional-developer-curated",
                "exampleCount": len(kw_data["examples"]),
                "splits": {"all": len(kw_data["examples"])},
                "files": [{"path": "keywords/dataset.json", "sha256": _sha256(kw_path)}],
            },
            "experimentC_staffSearch": {
                "datasetVersion": ss_profiles["datasetVersion"],
                "origin": "synthetic-fictional-developer-curated",
                "profileCount": len(ss_profiles["profiles"]),
                "coldStartProfileCount": sum(
                    1 for p in ss_profiles["profiles"] if len(p.get("verifiedPublications", [])) == 0
                ),
                "queryCount": len(ss_queries["queries"]),
                "splits": {"dev": 8, "held_out": 11},
                "relevanceScale": ss_judgments["scale"],
                "files": [
                    {"path": "staff-search/profiles.json", "sha256": _sha256(ss_profiles_path)},
                    {"path": "staff-search/queries.json", "sha256": _sha256(ss_queries_path)},
                    {"path": "staff-search/relevance-judgments.json", "sha256": _sha256(ss_judgments_path)},
                ],
            },
            "experimentD_collaborators": {
                "datasetVersion": col_subjects["datasetVersion"],
                "origin": "synthetic-fictional-developer-curated",
                "candidatePoolCount": len(ss_profiles["profiles"]),
                "subjectCount": len(col_subjects["subjects"]),
                "coldStartSubjectCount": sum(
                    1 for s in col_subjects["subjects"] if s["group"] == "cold_start_zero_pub"
                ),
                "relevanceScale": col_rel["scale"],
                "files": [
                    {"path": "collaborators/subjects.json", "sha256": _sha256(col_subjects_path)},
                    {"path": "collaborators/candidate-relevance.json", "sha256": _sha256(col_rel_path)},
                ],
            },
        },
    }
    (EVAL_DIR / "dataset-manifests.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )
    return manifest


def _run_script(script_rel: str) -> None:
    cmd = [sys.executable, str(EVAL_DIR / script_rel)]
    res = subprocess.run(cmd, check=False)
    if res.returncode != 0:
        raise RuntimeError(f"Evaluation script failed ({res.returncode}): {script_rel}")


def main() -> int:
    manifest = build_dataset_manifest()

    for script in (
        "run_embedding_smoke_test.py",
        "classification/evaluate.py",
        "keywords/evaluate.py",
        "staff-search/evaluate.py",
        "collaborators/evaluate.py",
    ):
        _run_script(script)

    cls_rep = json.loads((EVAL_DIR / "classification/results/phase18-classification-results.json").read_text())
    kw_rep = json.loads((EVAL_DIR / "keywords/results/phase18-keywords-results.json").read_text())
    ss_rep = json.loads((EVAL_DIR / "staff-search/results/phase18-staff-search-results.json").read_text())
    col_rep = json.loads((EVAL_DIR / "collaborators/results/phase18-collaborators-results.json").read_text())
    smoke_rep = json.loads((RESULTS_DIR / "latest-smoke-report.json").read_text())

    summary = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "environment": {
            "platform": platform.platform(),
            "machine": platform.machine(),
            "python": platform.python_version(),
        },
        "model": cls_rep["model"],
        "datasetManifest": manifest,
        "highlights": {
            "smoke": smoke_rep.get("timings"),
            "experimentA_classification_heldOut": {
                "threshold": cls_rep["configuration"]["validationSelectedThreshold"],
                "semantic": {k: v for k, v in cls_rep["heldOutMetrics"]["semantic"].items() if k != "perCategory"},
                "lexicalBaseline": {k: v for k, v in cls_rep["heldOutMetrics"]["lexicalBaseline"].items() if k != "perCategory"},
            },
            "experimentB_keywords": kw_rep["summary"],
            "experimentC_staffSearch_heldOut": ss_rep["heldOutMetrics"],
            "experimentC_staffSearch_overall": ss_rep["overallMetrics"],
            "experimentD_collaborators_overall": col_rep["overallMetrics"],
        },
    }

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    (RESULTS_DIR / "phase18-summary.json").write_text(
        json.dumps(summary, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(summary["highlights"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
