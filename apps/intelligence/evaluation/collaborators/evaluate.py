#!/usr/bin/env python3
"""Phase 16 Pilot Collaborator Recommendation Evaluation.

Compares four collaborator recommendation strategies on the exact same fictional
university academic staff population (16 profiles, including 5 cold-start 0-pub
staff, 10 evaluation subjects) using the real pretrained
`sentence-transformers/all-MiniLM-L6-v2` model:

1. Conventional metadata-overlap baseline (declared interests + specializations + confirmed areas)
2. Academic profile semantic only (ACADEMIC_PROFILE cosine >= 0.25)
3. Research expertise semantic only (STAFF_RESEARCH_EXPERTISE cosine >= 0.25)
4. Hybrid content-based (0.40 research + 0.30 profile + 0.20 declared + 0.10 confirmed,
   available-weight normalized preserving known zeros, minCombinedScore = 0.22)

Note: Pilot evaluation on fictional profiles. Formal institutional evaluation belongs to Phase 18.
"""
from __future__ import annotations

from datetime import datetime, timezone
import csv
import json
import math
from pathlib import Path
import platform
import sys
import time
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.core.config import load_settings
from app.core.model_manager import ModelManager
from app.services.aggregation_service import aggregate_vectors
from app.services.embedding_service import EmbeddingInputItem, EmbeddingService
from app.services.similarity_service import cosine_similarity

PROFILE_THRESHOLD = 0.25
RESEARCH_THRESHOLD = 0.25
MIN_COMBINED_SCORE = 0.22
MIN_CONVENTIONAL_SCORE = 0.15

HYBRID_WEIGHTS = {
    "research": 0.40,
    "profile": 0.30,
    "declared": 0.20,
    "confirmed": 0.10,
}

CONV_WEIGHTS = {
    "declared": 0.45,
    "specializations": 0.35,
    "confirmed": 0.20,
}


def build_profile_text(p: dict[str, Any]) -> tuple[str, str | None]:
    sections: list[str] = []
    specs = sorted({s.strip() for s in p.get("specializations", []) if s.strip()}, key=str.lower)
    if specs:
        sections.append(f"Academic specialization: {', '.join(specs)}.")
    if p.get("biography"):
        sections.append(f"Biography: {p['biography'].strip()}")
    quals = p.get("qualifications", [])
    if quals:
        q_str = "; ".join(f"{q['degree']} in {q['fieldOfStudy']}" for q in quals)
        sections.append(f"Qualifications: {q_str}.")
    ti = sorted({t.strip() for t in p.get("teachingInterests", []) if t.strip()}, key=str.lower)
    if ti:
        sections.append(f"Teaching interests: {', '.join(ti)}.")
    courses = p.get("coursesTaught", [])
    if courses:
        sections.append(f"Courses taught: {'; '.join(c['title'] for c in courses)}.")
    exps = p.get("experiences", [])
    if exps:
        e_str = "; ".join(f"{e['role']} at {e['institution']}" for e in exps)
        sections.append(f"Academic and professional experience: {e_str}.")
    achs = p.get("achievements", [])
    if achs:
        sections.append(f"Professional achievements: {'; '.join(a['title'] for a in achs)}.")
    interests = p.get("declaredResearchInterests", [])
    if interests:
        sections.append(f"Declared research interests: {', '.join(i['name'] for i in interests)}.")
    ctx = f"Academic specialization: {', '.join(specs)}." if specs else None
    return "\n".join(sections), ctx


def build_declared_interests_text(p: dict[str, Any]) -> str:
    interests = p.get("declaredResearchInterests", [])
    if not interests:
        return ""
    parts = [
        f"{i['name']} ({i['description']})" if i.get("description") else i["name"]
        for i in interests
    ]
    return f"Declared research interests: {'; '.join(parts)}."


def jaccard(set_a: set[str], set_b: set[str]) -> tuple[bool, float | None, int]:
    if not set_a or not set_b:
        return False, None, 0
    inter = len(set_a & set_b)
    union = len(set_a | set_b)
    return True, (inter / union if union > 0 else 0.0), inter


def score_conventional(
    subj: dict[str, Any],
    cand: dict[str, Any],
    confirmed_by_staff: dict[str, list[str]],
) -> tuple[bool, float, int]:
    d_ok, d_score, d_inter = jaccard(
        {i["name"].lower() for i in subj.get("declaredResearchInterests", [])},
        {i["name"].lower() for i in cand.get("declaredResearchInterests", [])},
    )
    s_ok, s_score, s_inter = jaccard(
        {s.strip().lower() for s in subj.get("specializations", [])},
        {s.strip().lower() for s in cand.get("specializations", [])},
    )
    c_ok, c_score, c_inter = jaccard(
        set(confirmed_by_staff.get(subj["id"], [])),
        set(confirmed_by_staff.get(cand["id"], [])),
    )
    w_sum = 0.0
    avail_w = 0.0
    pos = 0
    if d_ok and d_score is not None:
        w_sum += CONV_WEIGHTS["declared"] * d_score
        avail_w += CONV_WEIGHTS["declared"]
        if d_inter > 0:
            pos += 1
    if s_ok and s_score is not None:
        w_sum += CONV_WEIGHTS["specializations"] * s_score
        avail_w += CONV_WEIGHTS["specializations"]
        if s_inter > 0:
            pos += 1
    if c_ok and c_score is not None:
        w_sum += CONV_WEIGHTS["confirmed"] * c_score
        avail_w += CONV_WEIGHTS["confirmed"]
        if c_inter > 0:
            pos += 1
    score = w_sum / avail_w if avail_w > 0 else 0.0
    return (avail_w > 0 and pos >= 1 and score >= MIN_CONVENTIONAL_SCORE), score, pos


def score_hybrid(
    subj: dict[str, Any],
    cand: dict[str, Any],
    prof_vecs: dict[str, list[float]],
    res_vecs: dict[str, list[float]],
    confirmed_by_staff: dict[str, list[str]],
    *,
    min_combined_score: float = MIN_COMBINED_SCORE,
) -> tuple[bool, float, int, float, float]:
    sid, cid = subj["id"], cand["id"]
    p_sim = (
        cosine_similarity(prof_vecs[sid], prof_vecs[cid])
        if sid in prof_vecs and cid in prof_vecs
        else None
    )
    r_sim = (
        cosine_similarity(res_vecs[sid], res_vecs[cid])
        if sid in res_vecs and cid in res_vecs
        else None
    )
    d_ok, d_score, d_inter = jaccard(
        {i["name"].lower() for i in subj.get("declaredResearchInterests", [])},
        {i["name"].lower() for i in cand.get("declaredResearchInterests", [])},
    )
    c_ok, c_score, c_inter = jaccard(
        set(confirmed_by_staff.get(sid, [])),
        set(confirmed_by_staff.get(cid, [])),
    )

    sem_w_sum = 0.0
    sem_avail_w = 0.0
    pos = 0
    if r_sim is not None:
        sem_w_sum += HYBRID_WEIGHTS["research"] * max(0.0, r_sim)
        sem_avail_w += HYBRID_WEIGHTS["research"]
        if r_sim >= RESEARCH_THRESHOLD:
            pos += 1
    if p_sim is not None:
        sem_w_sum += HYBRID_WEIGHTS["profile"] * max(0.0, p_sim)
        sem_avail_w += HYBRID_WEIGHTS["profile"]
        if p_sim >= PROFILE_THRESHOLD:
            pos += 1

    sem_budget = HYBRID_WEIGHTS["research"] + HYBRID_WEIGHTS["profile"]
    sem_component = (sem_w_sum / sem_avail_w) * sem_budget if sem_avail_w > 0 else 0.0

    struct_component = 0.0
    avail_w = sem_avail_w
    if d_ok and d_score is not None:
        struct_component += HYBRID_WEIGHTS["declared"] * d_score
        avail_w += HYBRID_WEIGHTS["declared"]
        if d_inter > 0:
            pos += 1
    if c_ok and c_score is not None:
        struct_component += HYBRID_WEIGHTS["confirmed"] * c_score
        avail_w += HYBRID_WEIGHTS["confirmed"]
        if c_inter > 0:
            pos += 1

    combined = sem_component + struct_component
    best_sim = max([x for x in [p_sim, r_sim] if x is not None], default=-2.0)
    eligible = avail_w > 0 and pos >= 1 and combined >= min_combined_score
    return eligible, combined, pos, avail_w, best_sim


def precision_at_k(ranked_ids: list[str], rel_grades: dict[str, int], k: int) -> float:
    top_k = ranked_ids[:k]
    if not top_k:
        return 0.0
    return sum(1 for sid in top_k if rel_grades.get(sid, 0) >= 2) / k


def recall_at_k(ranked_ids: list[str], rel_grades: dict[str, int], k: int) -> float:
    total_rel = sum(1 for g in rel_grades.values() if g >= 2)
    if total_rel == 0:
        return 1.0 if len(ranked_ids) == 0 else 0.0
    return sum(1 for sid in ranked_ids[:k] if rel_grades.get(sid, 0) >= 2) / total_rel


def reciprocal_rank(ranked_ids: list[str], rel_grades: dict[str, int]) -> float:
    for idx, sid in enumerate(ranked_ids, start=1):
        if rel_grades.get(sid, 0) >= 2:
            return 1.0 / idx
    return 0.0


def ndcg_at_k(ranked_ids: list[str], rel_grades: dict[str, int], k: int) -> float:
    def dcg(grades: list[int]) -> float:
        return sum((2**g - 1) / math.log2(i + 2) for i, g in enumerate(grades[:k]))

    idcg = dcg(sorted(rel_grades.values(), reverse=True))
    if idcg <= 0:
        return 1.0 if len(ranked_ids) == 0 else 0.0
    return dcg([rel_grades.get(sid, 0) for sid in ranked_ids[:k]]) / idcg


def main() -> int:
    base_dir = Path(__file__).resolve().parent
    profiles_data = json.loads(
        (base_dir.parent / "staff-search" / "profiles.json").read_text(encoding="utf-8")
    )
    subjects_data = json.loads((base_dir / "subjects.json").read_text(encoding="utf-8"))
    judgments_data = json.loads(
        (base_dir / "candidate-relevance.json").read_text(encoding="utf-8")
    )

    profiles = profiles_data["profiles"]
    profiles_by_id = {p["id"]: p for p in profiles}
    confirmed_by_staff = subjects_data["confirmedPublicationAreasByStaff"]
    subjects = subjects_data["subjects"]
    judgments = judgments_data["judgments"]

    settings = load_settings()
    manager = ModelManager(settings)
    embedding_service = EmbeddingService(manager, settings)

    t_load = time.perf_counter()
    meta = manager.ensure_loaded()
    model_load_ms = round((time.perf_counter() - t_load) * 1000.0, 2)

    # 1. Generate ACADEMIC_PROFILE embeddings for all 16 profiles
    t_prof = time.perf_counter()
    prof_items = []
    for p in profiles:
        text, ctx = build_profile_text(p)
        prof_items.append(EmbeddingInputItem(id=p["id"], text=text, context_prefix=ctx))
    prof_vecs = {
        item.id: item.embedding
        for item in embedding_service.generate_embeddings(prof_items).items
    }
    profile_embed_ms = round((time.perf_counter() - t_prof) * 1000.0, 2)

    # 2. Generate STAFF_RESEARCH_EXPERTISE embeddings (verified pubs 0.7 + declared interests 0.3)
    t_res = time.perf_counter()
    res_vecs: dict[str, list[float]] = {}
    for p in profiles:
        pubs = p.get("verifiedPublications", [])
        pub_vecs: list[list[float]] = []
        if pubs:
            pub_items = [
                EmbeddingInputItem(
                    id=pub["id"],
                    text=f"Title: {pub['title']}\nAbstract: {pub['abstract']}\nAuthor-provided keywords: {', '.join(pub.get('keywords', []))}.",
                    context_prefix=f"Title: {pub['title']}",
                )
                for pub in pubs
            ]
            pub_vecs = [
                item.embedding for item in embedding_service.generate_embeddings(pub_items).items
            ]
        int_text = build_declared_interests_text(p)
        int_vec = (
            embedding_service.generate_embeddings(
                [EmbeddingInputItem(id=f"{p['id']}-int", text=int_text)]
            ).items[0].embedding
            if int_text
            else None
        )
        if pub_vecs and int_vec is not None:
            mean_pub = aggregate_vectors(pub_vecs, expected_dimension=meta.dimension)
            res_vecs[p["id"]] = aggregate_vectors(
                [mean_pub, int_vec], weights=[0.7, 0.3], expected_dimension=meta.dimension
            )
        elif pub_vecs:
            res_vecs[p["id"]] = aggregate_vectors(pub_vecs, expected_dimension=meta.dimension)
        elif int_vec is not None:
            res_vecs[p["id"]] = int_vec
    research_embed_ms = round((time.perf_counter() - t_res) * 1000.0, 2)

    # 3. Evaluate all 5 strategies for each subject (same-unit, conventional, profile, research, hybrid)
    methods = ["sameUnitBaseline", "conventional", "profileSemantic", "researchSemantic", "hybrid"]
    per_subject: list[dict[str, Any]] = []
    ranking_latencies_ms: list[float] = []
    top5_candidates_seen: dict[str, set[str]] = {m: set() for m in methods}

    for subj_entry in subjects:
        sid = subj_entry["staffId"]
        subj = profiles_by_id[sid]
        rel_grades = {
            cid: int(info["grade"]) for cid, info in judgments.get(sid, {}).items()
        }
        other_profiles = [p for p in profiles if p["id"] != sid]

        t0 = time.perf_counter()
        unit_ranked = []
        conv_ranked = []
        prof_ranked = []
        res_ranked = []
        hyb_ranked = []

        for cand in other_profiles:
            cid = cand["id"]
            unit_score = 2 if cand["department"] == subj["department"] else (1 if cand["faculty"] == subj["faculty"] else 0)
            if unit_score > 0:
                unit_ranked.append((unit_score, cand["lastName"], cid))

            c_elig, c_score, c_pos = score_conventional(subj, cand, confirmed_by_staff)
            if c_elig:
                conv_ranked.append((c_score, c_pos, cand["lastName"], cid))

            if sid in prof_vecs and cid in prof_vecs:
                ps = cosine_similarity(prof_vecs[sid], prof_vecs[cid])
                if ps >= PROFILE_THRESHOLD:
                    prof_ranked.append((ps, cand["lastName"], cid))

            if sid in res_vecs and cid in res_vecs:
                rs = cosine_similarity(res_vecs[sid], res_vecs[cid])
                if rs >= RESEARCH_THRESHOLD:
                    res_ranked.append((rs, cand["lastName"], cid))

            h_elig, h_score, h_pos, h_w, h_sim = score_hybrid(
                subj, cand, prof_vecs, res_vecs, confirmed_by_staff
            )
            if h_elig:
                hyb_ranked.append((h_score, h_pos, h_w, h_sim, cand["lastName"], cid))

        unit_ranked.sort(key=lambda x: (-x[0], x[1], x[2]))
        conv_ranked.sort(key=lambda x: (-round(x[0], 12), -x[1], x[2], x[3]))
        prof_ranked.sort(key=lambda x: (-round(x[0], 12), x[1], x[2]))
        res_ranked.sort(key=lambda x: (-round(x[0], 12), x[1], x[2]))
        hyb_ranked.sort(key=lambda x: (-round(x[0], 12), -x[1], -round(x[2], 12), -round(x[3], 12), x[4], x[5]))
        ranking_latencies_ms.append((time.perf_counter() - t0) * 1000.0)

        rankings = {
            "sameUnitBaseline": [x[-1] for x in unit_ranked],
            "conventional": [x[-1] for x in conv_ranked],
            "profileSemantic": [x[-1] for x in prof_ranked],
            "researchSemantic": [x[-1] for x in res_ranked],
            "hybrid": [x[-1] for x in hyb_ranked],
        }

        metrics: dict[str, dict[str, float]] = {}
        cross_dept_metrics: dict[str, float] = {}
        cross_fac_metrics: dict[str, float] = {}

        for m in methods:
            r_ids = rankings[m]
            top5_candidates_seen[m].update(r_ids[:5])
            metrics[m] = {
                "p5": round(precision_at_k(r_ids, rel_grades, 5), 4),
                "p10": round(precision_at_k(r_ids, rel_grades, 10), 4),
                "r5": round(recall_at_k(r_ids, rel_grades, 5), 4),
                "r10": round(recall_at_k(r_ids, rel_grades, 10), 4),
                "mrr": round(reciprocal_rank(r_ids, rel_grades), 4),
                "ndcg5": round(ndcg_at_k(r_ids, rel_grades, 5), 4),
                "ndcg10": round(ndcg_at_k(r_ids, rel_grades, 10), 4),
                "hit5": 1.0 if any(rel_grades.get(cid, 0) >= 2 for cid in r_ids[:5]) else 0.0,
                "hasRecs": 1.0 if len(r_ids) > 0 else 0.0,
            }
            cd_ids = [cid for cid in r_ids if profiles_by_id[cid]["department"] != subj["department"]]
            cd_rel = {cid: g for cid, g in rel_grades.items() if profiles_by_id[cid]["department"] != subj["department"]}
            cf_ids = [cid for cid in r_ids if profiles_by_id[cid]["faculty"] != subj["faculty"]]
            cf_rel = {cid: g for cid, g in rel_grades.items() if profiles_by_id[cid]["faculty"] != subj["faculty"]}
            cross_dept_metrics[m] = round(reciprocal_rank(cd_ids, cd_rel), 4) if any(g >= 2 for g in cd_rel.values()) else -1.0
            cross_fac_metrics[m] = round(reciprocal_rank(cf_ids, cf_rel), 4) if any(g >= 2 for g in cf_rel.values()) else -1.0

        per_subject.append(
            {
                "staffId": sid,
                "group": subj_entry["group"],
                "expected": rel_grades,
                "rankingsTop5": {m: rankings[m][:5] for m in methods},
                "metrics": metrics,
                "crossDepartmentMrr": cross_dept_metrics,
                "crossFacultyMrr": cross_fac_metrics,
            }
        )

    n = len(per_subject)
    cold_subjects = [s for s in per_subject if s["group"] == "cold_start_zero_pub"]
    published_subjects = [s for s in per_subject if s["group"] != "cold_start_zero_pub"]

    # Threshold sensitivity sweep on hybrid minCombinedScore
    threshold_sweep: list[dict[str, Any]] = []
    for cand_min in (0.18, 0.22, 0.28, 0.35):
        mrrs = []
        p5s = []
        cov = 0
        for subj_entry in subjects:
            sid = subj_entry["staffId"]
            subj = profiles_by_id[sid]
            rel_g = {cid: int(info["grade"]) for cid, info in judgments.get(sid, {}).items()}
            ranked = []
            for cand in profiles:
                if cand["id"] == sid:
                    continue
                ok, sc, ps, w, bsim = score_hybrid(
                    subj, cand, prof_vecs, res_vecs, confirmed_by_staff, min_combined_score=cand_min
                )
                if ok:
                    ranked.append((sc, ps, w, bsim, cand["lastName"], cand["id"]))
            ranked.sort(key=lambda x: (-round(x[0], 12), -x[1], -round(x[2], 12), -round(x[3], 12), x[4], x[5]))
            ids = [x[-1] for x in ranked]
            if ids:
                cov += 1
            mrrs.append(reciprocal_rank(ids, rel_g))
            p5s.append(precision_at_k(ids, rel_g, 5))
        threshold_sweep.append(
            {
                "minCombinedScore": cand_min,
                "precisionAt5": round(sum(p5s) / len(subjects), 4),
                "mrr": round(sum(mrrs) / len(subjects), 4),
                "subjectCoverage": round(cov / len(subjects), 4),
            }
        )

    overall: dict[str, dict[str, float]] = {}
    for m in methods:
        cd_vals = [s["crossDepartmentMrr"][m] for s in per_subject if s["crossDepartmentMrr"][m] >= 0]
        cf_vals = [s["crossFacultyMrr"][m] for s in per_subject if s["crossFacultyMrr"][m] >= 0]
        overall[m] = {
            "precisionAt5": round(sum(s["metrics"][m]["p5"] for s in per_subject) / n, 4),
            "precisionAt10": round(sum(s["metrics"][m]["p10"] for s in per_subject) / n, 4),
            "recallAt5": round(sum(s["metrics"][m]["r5"] for s in per_subject) / n, 4),
            "recallAt10": round(sum(s["metrics"][m]["r10"] for s in per_subject) / n, 4),
            "mrr": round(sum(s["metrics"][m]["mrr"] for s in per_subject) / n, 4),
            "ndcgAt5": round(sum(s["metrics"][m]["ndcg5"] for s in per_subject) / n, 4),
            "ndcgAt10": round(sum(s["metrics"][m]["ndcg10"] for s in per_subject) / n, 4),
            "hitRateAt5": round(sum(s["metrics"][m]["hit5"] for s in per_subject) / n, 4),
            "subjectCoverage": round(sum(s["metrics"][m]["hasRecs"] for s in per_subject) / n, 4),
            "candidateCoverage": round(len(top5_candidates_seen[m]) / len(profiles), 4),
            "coldStartSubjectCoverage": round(
                sum(s["metrics"][m]["hasRecs"] for s in cold_subjects) / max(1, len(cold_subjects)),
                4,
            ),
            "coldStartMrr": round(
                sum(s["metrics"][m]["mrr"] for s in cold_subjects) / max(1, len(cold_subjects)),
                4,
            ),
            "publishedMrr": round(
                sum(s["metrics"][m]["mrr"] for s in published_subjects) / max(1, len(published_subjects)),
                4,
            ),
            "crossDepartmentMrr": round(sum(cd_vals) / max(1, len(cd_vals)), 4),
            "crossFacultyMrr": round(sum(cf_vals) / max(1, len(cf_vals)), 4),
        }

    sorted_lat = sorted(ranking_latencies_ms)
    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "datasetVersion": subjects_data["datasetVersion"],
        "scopeNote": "Synthetic/fictional benchmark across 16 academic profiles (10 evaluation subjects including 3 cold-start 0-pub subjects) comparing 5 recommendation baselines in Phase 18 (not independent human faculty judgments).",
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
            "profileThreshold": PROFILE_THRESHOLD,
            "researchThreshold": RESEARCH_THRESHOLD,
            "minCombinedScore": MIN_COMBINED_SCORE,
            "minConventionalScore": MIN_CONVENTIONAL_SCORE,
            "hybridWeights": HYBRID_WEIGHTS,
            "conventionalWeights": CONV_WEIGHTS,
        },
        "timings": {
            "modelLoadMs": model_load_ms,
            "profileBatchEmbedMs": profile_embed_ms,
            "researchBatchEmbedMs": research_embed_ms,
            "perSubjectRankingMeanMs": round(sum(sorted_lat) / len(sorted_lat), 3),
            "perSubjectRankingMedianMs": round(sorted_lat[len(sorted_lat) // 2], 3),
            "perSubjectRankingMaxMs": round(sorted_lat[-1], 3),
        },
        "thresholdSweep": threshold_sweep,
        "overallMetrics": overall,
        "subjects": per_subject,
    }

    results_dir = base_dir / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(report, indent=2) + "\n"
    (results_dir / "latest-collaborator-eval.json").write_text(payload, encoding="utf-8")
    (results_dir / "phase18-collaborators-results.json").write_text(payload, encoding="utf-8")

    with (results_dir / "phase18-collaborators-ablation.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow([
            "method", "precisionAt5", "precisionAt10", "recallAt5", "recallAt10",
            "mrr", "ndcgAt5", "ndcgAt10", "hitRateAt5",
            "subjectCoverage", "candidateCoverage", "coldStartSubjectCoverage", "coldStartMrr",
            "publishedMrr", "crossDepartmentMrr", "crossFacultyMrr",
        ])
        for m_key in methods:
            row = overall[m_key]
            writer.writerow([
                m_key, row["precisionAt5"], row["precisionAt10"], row["recallAt5"], row["recallAt10"],
                row["mrr"], row["ndcgAt5"], row["ndcgAt10"], row["hitRateAt5"],
                row["subjectCoverage"], row["candidateCoverage"],
                row["coldStartSubjectCoverage"], row["coldStartMrr"], row["publishedMrr"],
                row["crossDepartmentMrr"], row["crossFacultyMrr"],
            ])

    print(payload)
    manager.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
