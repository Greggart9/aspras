#!/usr/bin/env python3
"""Phase 15 Pilot Retrieval Evaluation: Conventional vs Semantic vs Hybrid Academic Staff Search.

Evaluates four retrieval methods on the exact same fictional university dataset using
the real pretrained `sentence-transformers/all-MiniLM-L6-v2` model:
1. Conventional text search baseline (exact replica of Phase 11 AND-token + field scoring)
2. Profile semantic only (ACADEMIC_PROFILE cosine similarity >= threshold)
3. Research semantic only (STAFF_RESEARCH_EXPERTISE cosine similarity >= threshold)
4. Hybrid (Weighted RRF 0.50 / 0.25 / 0.25, k=60 + exact normalized full-name priority)

Note: This is a pilot evaluation on fictional academic profiles. Formal institutional
evaluation with expanded queries belongs to Phase 18.
"""
from __future__ import annotations

from datetime import datetime, timezone
import csv
import json
import math
from pathlib import Path
import platform
import re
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
RRF_K = 60
WEIGHTS = {
    "profile": 0.50,
    "research": 0.25,
    "conventional": 0.25,
}
DEV_QUERY_IDS = {"q-01", "q-03", "q-05", "q-07", "q-12", "q-14", "q-16", "q-18"}
DEV_WEIGHT_CANDIDATES = [
    {"profile": 0.50, "research": 0.25, "conventional": 0.25},
    {"profile": 0.60, "research": 0.20, "conventional": 0.20},
    {"profile": 0.40, "research": 0.40, "conventional": 0.20},
    {"profile": 0.34, "research": 0.33, "conventional": 0.33},
]
TITLE_PREFIX_RE = re.compile(
    r"^(?:prof\.?|professor|dr\.?|doctor|mr\.?|mrs\.?|ms\.?|engr\.?|assoc\.?\s+prof\.?)\s+",
    re.IGNORECASE,
)


def build_profile_text(p: dict[str, Any]) -> tuple[str, str | None]:
    """Mirrors Express `buildAcademicProfileRepresentation` (privacy-safe, excludes name/email/office)."""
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
        sections.append(
            f"Declared research interests: {', '.join(i['name'] for i in interests)}."
        )
    context_prefix = f"Academic specialization: {', '.join(specs)}." if specs else None
    return "\n".join(sections), context_prefix


def build_declared_interests_text(p: dict[str, Any]) -> str:
    interests = p.get("declaredResearchInterests", [])
    if not interests:
        return ""
    parts = [
        f"{i['name']} ({i['description']})" if i.get("description") else i["name"]
        for i in interests
    ]
    return f"Declared research interests: {'; '.join(parts)}."


def matches_filters(profile: dict[str, Any], filters: dict[str, str]) -> bool:
    if filters.get("faculty") and profile["faculty"] != filters["faculty"]:
        return False
    if filters.get("department") and profile["department"] != filters["department"]:
        return False
    if filters.get("rank") and profile["academicRank"] != filters["rank"]:
        return False
    return True


def normalize_query(raw: str) -> tuple[str, str, list[str]]:
    collapsed = re.sub(r"\s+", " ", raw.strip()).lower()
    without_title = TITLE_PREFIX_RE.sub("", collapsed).strip() or collapsed
    seen: set[str] = set()
    tokens: list[str] = []
    for part in without_title.split():
        cleaned = part.strip(",;:()[]")
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            tokens.append(cleaned)
            if len(tokens) >= 8:
                break
    return collapsed, without_title, tokens


def is_exact_name(profile: dict[str, Any], normalized: str, without_title: str) -> bool:
    first = profile["firstName"].strip().lower()
    middle = (profile.get("middleName") or "").strip().lower()
    last = profile["lastName"].strip().lower()
    title = (profile.get("academicTitle") or "").strip().lower()
    full_no_mid = " ".join(x for x in [first, last] if x)
    full_with_mid = " ".join(x for x in [first, middle, last] if x)
    disp_with_mid = " ".join(x for x in [title, first, middle, last] if x)
    disp_no_mid = " ".join(x for x in [title, first, last] if x)
    return (
        without_title in (full_no_mid, full_with_mid)
        or normalized in (disp_with_mid, disp_no_mid)
    )


def conventional_search(
    query: str, profiles: list[dict[str, Any]], filters: dict[str, str]
) -> list[dict[str, Any]]:
    """Faithful replica of Express Phase 11 `scoreConventionalStaffMatch`."""
    normalized, without_title, tokens = normalize_query(query)
    if not tokens:
        return []

    scored: list[dict[str, Any]] = []
    for p in profiles:
        if not matches_filters(p, filters):
            continue
        first = p["firstName"].lower()
        middle = (p.get("middleName") or "").lower()
        last = p["lastName"].lower()
        title = (p.get("academicTitle") or "").lower()
        full_disp = " ".join(x for x in [title, first, middle, last] if x)
        dept = p["department"].lower()
        fac = p["faculty"].lower()
        rank = p["academicRank"].lower()
        bio = (p.get("biography") or "").lower()
        specs = [s.lower() for s in p.get("specializations", [])]
        ti = [t.lower() for t in p.get("teachingInterests", [])]
        quals = [f"{q['degree']} {q['fieldOfStudy']} {q['institution']}".lower() for q in p.get("qualifications", [])]
        courses = [f"{c.get('code', '')} {c['title']}".lower() for c in p.get("coursesTaught", [])]
        exps = [f"{e['role']} {e['institution']}".lower() for e in p.get("experiences", [])]
        interests = [i["name"].lower() for i in p.get("declaredResearchInterests", [])]
        pubs = [
            f"{pub['title']} {' '.join(pub.get('keywords', []))}".lower()
            for pub in p.get("verifiedPublications", [])
        ]

        all_match = True
        for tok in tokens:
            if not (
                tok in full_disp
                or tok in rank
                or tok in dept
                or tok in fac
                or tok in bio
                or any(tok in s for s in specs)
                or any(tok in t for t in ti)
                or any(tok in q for q in quals)
                or any(tok in c for c in courses)
                or any(tok in e for e in exps)
                or any(tok in i for i in interests)
                or any(tok in pb for pb in pubs)
            ):
                all_match = False
                break
        if not all_match:
            continue

        exact = is_exact_name(p, normalized, without_title)
        score = 0
        if exact:
            score += 1000
        elif all(tok in first or tok in last or (middle and tok in middle) for tok in tokens):
            score += 700 if len(tokens) >= 2 else 520
        elif any(tok in first or tok in last for tok in tokens):
            score += 260

        if any(s == normalized for s in specs):
            score += 380
        elif any(normalized in s for s in specs) or all(any(t in s for s in specs) for t in tokens):
            score += 300
        elif any(any(t in s for s in specs) for t in tokens):
            score += 180

        if normalized in dept or normalized in fac:
            score += 220
        elif any(t in dept or t in fac for t in tokens):
            score += 130

        if (
            any(any(t in x for x in ti) for t in tokens)
            or any(any(t in x for x in courses) for t in tokens)
            or any(any(t in x for x in quals) for t in tokens)
        ):
            score += 160
        if any(t in bio for t in tokens) or any(any(t in x for x in exps) for t in tokens):
            score += 110
        if any(any(t in x for x in interests) for t in tokens):
            score += 90
        if any(any(t in x for x in pubs) for t in tokens):
            score += 60
        if score == 0:
            score = 50

        scored.append(
            {
                "staffId": p["id"],
                "score": score,
                "isExactName": exact,
                "lastName": p["lastName"],
                "firstName": p["firstName"],
            }
        )

    scored.sort(key=lambda x: (-x["score"], x["lastName"], x["firstName"], x["staffId"]))
    for idx, item in enumerate(scored, start=1):
        item["rank"] = idx
    return scored


def semantic_search(
    query_vec: list[float],
    vectors_by_staff: dict[str, list[float]],
    profiles: list[dict[str, Any]],
    filters: dict[str, str],
    threshold: float,
) -> list[dict[str, Any]]:
    hits: list[dict[str, Any]] = []
    for p in profiles:
        if not matches_filters(p, filters):
            continue
        vec = vectors_by_staff.get(p["id"])
        if vec is None:
            continue
        sim = cosine_similarity(query_vec, vec)
        if sim >= threshold:
            hits.append({"staffId": p["id"], "similarity": sim})
    hits.sort(key=lambda x: (-x["similarity"], x["staffId"]))
    for idx, item in enumerate(hits, start=1):
        item["rank"] = idx
    return hits


def hybrid_rrf_fuse(
    conv_hits: list[dict[str, Any]],
    profile_hits: list[dict[str, Any]],
    research_hits: list[dict[str, Any]],
    weights: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    w = weights or WEIGHTS
    by_id: dict[str, dict[str, Any]] = {}

    def ensure(sid: str) -> dict[str, Any]:
        if sid not in by_id:
            by_id[sid] = {
                "staffId": sid,
                "priorityTier": 1,
                "rrfScore": 0.0,
                "bestSim": -2.0,
                "convScore": -1,
            }
        return by_id[sid]

    for h in conv_hits:
        e = ensure(h["staffId"])
        e["rrfScore"] += w["conventional"] / (RRF_K + h["rank"])
        e["convScore"] = h["score"]
        if h["isExactName"]:
            e["priorityTier"] = 0

    for h in profile_hits:
        e = ensure(h["staffId"])
        e["rrfScore"] += w["profile"] / (RRF_K + h["rank"])
        e["bestSim"] = max(e["bestSim"], h["similarity"])

    for h in research_hits:
        e = ensure(h["staffId"])
        e["rrfScore"] += w["research"] / (RRF_K + h["rank"])
        e["bestSim"] = max(e["bestSim"], h["similarity"])

    items = list(by_id.values())
    items.sort(key=lambda x: (x["priorityTier"], -round(x["rrfScore"], 12), -round(x["bestSim"], 12), -x["convScore"], x["staffId"]))
    return items


def precision_at_k(ranked_ids: list[str], rel_grades: dict[str, int], k: int) -> float:
    top_k = ranked_ids[:k]
    if not top_k:
        return 0.0
    hits = sum(1 for sid in top_k if rel_grades.get(sid, 0) >= 2)
    return hits / k


def recall_at_k(ranked_ids: list[str], rel_grades: dict[str, int], k: int) -> float:
    total_rel = sum(1 for g in rel_grades.values() if g >= 2)
    if total_rel == 0:
        return 1.0 if len(ranked_ids) == 0 else 0.0
    hits = sum(1 for sid in ranked_ids[:k] if rel_grades.get(sid, 0) >= 2)
    return hits / total_rel


def reciprocal_rank(ranked_ids: list[str], rel_grades: dict[str, int]) -> float:
    for idx, sid in enumerate(ranked_ids, start=1):
        if rel_grades.get(sid, 0) >= 2:
            return 1.0 / idx
    return 0.0


def ndcg_at_k(ranked_ids: list[str], rel_grades: dict[str, int], k: int) -> float:
    def dcg(grades: list[int]) -> float:
        return sum((2**g - 1) / math.log2(i + 2) for i, g in enumerate(grades[:k]))

    ideal_grades = sorted(rel_grades.values(), reverse=True)
    idcg = dcg(ideal_grades)
    if idcg <= 0:
        return 1.0 if len(ranked_ids) == 0 else 0.0
    actual_grades = [rel_grades.get(sid, 0) for sid in ranked_ids[:k]]
    return dcg(actual_grades) / idcg


def summarize_metrics(
    per_query: list[dict[str, Any]], method_key: str
) -> dict[str, float]:
    pos = [q for q in per_query if q["category"] != "no_match"]
    no_match = [q for q in per_query if q["category"] == "no_match"]
    n = max(1, len(pos))
    return {
        "precisionAt5": round(sum(q["metrics"][method_key]["p5"] for q in pos) / n, 4),
        "precisionAt10": round(sum(q["metrics"][method_key]["p10"] for q in pos) / n, 4),
        "recallAt5": round(sum(q["metrics"][method_key]["r5"] for q in pos) / n, 4),
        "recallAt10": round(sum(q["metrics"][method_key]["r10"] for q in pos) / n, 4),
        "mrr": round(sum(q["metrics"][method_key]["mrr"] for q in pos) / n, 4),
        "ndcgAt5": round(sum(q["metrics"][method_key]["ndcg5"] for q in pos) / n, 4),
        "ndcgAt10": round(sum(q["metrics"][method_key]["ndcg10"] for q in pos) / n, 4),
        "hitRateAt5": round(sum(q["metrics"][method_key]["hit5"] for q in pos) / n, 4),
        "noMatchAccuracy": round(
            sum(1 for q in no_match if len(q["rankings"][method_key]) == 0) / max(1, len(no_match)),
            4,
        ),
    }


def main() -> int:
    base_dir = Path(__file__).resolve().parent
    profiles_data = json.loads((base_dir / "profiles.json").read_text(encoding="utf-8"))
    queries_data = json.loads((base_dir / "queries.json").read_text(encoding="utf-8"))
    judgments_data = json.loads((base_dir / "relevance-judgments.json").read_text(encoding="utf-8"))

    profiles = profiles_data["profiles"]
    queries = queries_data["queries"]
    judgments = judgments_data["judgments"]

    settings = load_settings()
    manager = ModelManager(settings)
    embedding_service = EmbeddingService(manager, settings)

    t_load = time.perf_counter()
    meta = manager.ensure_loaded()
    model_load_ms = round((time.perf_counter() - t_load) * 1000.0, 2)

    # 1. Generate ACADEMIC_PROFILE embeddings for all 16 profiles (including 5 cold-start 0-pub staff)
    t_prof = time.perf_counter()
    profile_inputs: list[EmbeddingInputItem] = []
    for p in profiles:
        text, ctx = build_profile_text(p)
        profile_inputs.append(EmbeddingInputItem(id=p["id"], text=text, context_prefix=ctx))
    profile_embed_res = embedding_service.generate_embeddings(profile_inputs)
    profile_embed_ms = round((time.perf_counter() - t_prof) * 1000.0, 2)
    profile_vectors = {item.id: item.embedding for item in profile_embed_res.items}

    # 2. Generate STAFF_RESEARCH_EXPERTISE embeddings (verified publications 0.7 + declared interests 0.3)
    t_res = time.perf_counter()
    research_vectors: dict[str, list[float]] = {}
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
            pub_vecs = [item.embedding for item in embedding_service.generate_embeddings(pub_items).items]

        interest_text = build_declared_interests_text(p)
        interest_vec = (
            embedding_service.generate_embeddings([EmbeddingInputItem(id=f"{p['id']}-int", text=interest_text)]).items[0].embedding
            if interest_text
            else None
        )

        if pub_vecs and interest_vec is not None:
            mean_pub = aggregate_vectors(pub_vecs, expected_dimension=meta.dimension)
            research_vectors[p["id"]] = aggregate_vectors(
                [mean_pub, interest_vec], weights=[0.7, 0.3], expected_dimension=meta.dimension
            )
        elif pub_vecs:
            research_vectors[p["id"]] = aggregate_vectors(pub_vecs, expected_dimension=meta.dimension)
        elif interest_vec is not None:
            research_vectors[p["id"]] = interest_vec
    research_embed_ms = round((time.perf_counter() - t_res) * 1000.0, 2)

    # 3. Evaluate every query across all 4 methods (tracking dev vs held_out cleanly)
    query_latencies_ms: list[float] = []
    per_query_results: list[dict[str, Any]] = []
    cached_hits_by_query: dict[str, tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], dict[str, int]]] = {}

    for q in queries:
        qid = q["id"]
        q_text = q["query"]
        q_filters = q.get("filters") or {}
        rel_grades = {sid: int(info["grade"]) for sid, info in judgments.get(qid, {}).items()}
        split = "dev" if qid in DEV_QUERY_IDS else "held_out"

        tq = time.perf_counter()
        q_vec = embedding_service.generate_embeddings([EmbeddingInputItem(id=qid, text=q_text)]).items[0].embedding
        q_embed_ms = (time.perf_counter() - tq) * 1000.0
        query_latencies_ms.append(q_embed_ms)

        conv_hits = conventional_search(q_text, profiles, q_filters)
        prof_hits = semantic_search(q_vec, profile_vectors, profiles, q_filters, PROFILE_THRESHOLD)
        res_hits = semantic_search(q_vec, research_vectors, profiles, q_filters, RESEARCH_THRESHOLD)
        hyb_hits = hybrid_rrf_fuse(conv_hits, prof_hits, res_hits)
        cached_hits_by_query[qid] = (conv_hits, prof_hits, res_hits, rel_grades)

        rankings = {
            "conventional": [h["staffId"] for h in conv_hits],
            "profileSemantic": [h["staffId"] for h in prof_hits],
            "researchSemantic": [h["staffId"] for h in res_hits],
            "hybrid": [h["staffId"] for h in hyb_hits],
        }

        metrics: dict[str, dict[str, float]] = {}
        for m_key, ranked_ids in rankings.items():
            metrics[m_key] = {
                "p5": round(precision_at_k(ranked_ids, rel_grades, 5), 4),
                "p10": round(precision_at_k(ranked_ids, rel_grades, 10), 4),
                "r5": round(recall_at_k(ranked_ids, rel_grades, 5), 4),
                "r10": round(recall_at_k(ranked_ids, rel_grades, 10), 4),
                "mrr": round(reciprocal_rank(ranked_ids, rel_grades), 4),
                "ndcg5": round(ndcg_at_k(ranked_ids, rel_grades, 5), 4),
                "ndcg10": round(ndcg_at_k(ranked_ids, rel_grades, 10), 4),
                "hit5": 1.0 if any(rel_grades.get(sid, 0) >= 2 for sid in ranked_ids[:5]) else 0.0,
            }

        per_query_results.append(
            {
                "id": qid,
                "split": split,
                "category": q["category"],
                "query": q_text,
                "filters": q_filters,
                "expected": rel_grades,
                "queryEmbedMs": round(q_embed_ms, 2),
                "topProfileSimilarity": round(prof_hits[0]["similarity"], 4) if prof_hits else None,
                "rankings": {k: v[:5] for k, v in rankings.items()},
                "metrics": metrics,
            }
        )

    methods = ["conventional", "profileSemantic", "researchSemantic", "hybrid"]
    overall = {m: summarize_metrics(per_query_results, m) for m in methods}
    dev_queries = [q for q in per_query_results if q["split"] == "dev"]
    held_out_queries = [q for q in per_query_results if q["split"] == "held_out"]
    dev_summary = {m: summarize_metrics(dev_queries, m) for m in methods}
    held_out_summary = {m: summarize_metrics(held_out_queries, m) for m in methods}

    # Dev-only RRF weight ablation (held-out remains untouched)
    dev_weight_sweep: list[dict[str, Any]] = []
    for cand_w in DEV_WEIGHT_CANDIDATES:
        pos_dev = [q for q in dev_queries if q["category"] != "no_match"]
        mrr_sum = 0.0
        ndcg5_sum = 0.0
        for q in pos_dev:
            ch, ph, rh, rel_g = cached_hits_by_query[q["id"]]
            fused = [h["staffId"] for h in hybrid_rrf_fuse(ch, ph, rh, weights=cand_w)]
            mrr_sum += reciprocal_rank(fused, rel_g)
            ndcg5_sum += ndcg_at_k(fused, rel_g, 5)
        n_pos = max(1, len(pos_dev))
        dev_weight_sweep.append(
            {
                "weights": cand_w,
                "devPositiveCount": len(pos_dev),
                "mrr": round(mrr_sum / n_pos, 4),
                "ndcgAt5": round(ndcg5_sum / n_pos, 4),
            }
        )

    def subset_mrr(cats: set[str]) -> dict[str, float]:
        sub = [q for q in per_query_results if q["category"] in cats]
        return {
            m: round(sum(q["metrics"][m]["mrr"] for q in sub) / max(1, len(sub)), 4)
            for m in methods
        }

    # Cold-start vs published retrieval slice
    cold_start_queries = [q for q in per_query_results if q["category"] in {"cold_start", "teaching", "experience"}]
    published_queries = [q for q in per_query_results if q["category"] in {"research", "interdisciplinary", "semantic_paraphrase"}]

    sorted_lat = sorted(query_latencies_ms)
    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "datasetVersion": profiles_data["datasetVersion"],
        "scopeNote": "Synthetic/fictional benchmark over 16 academic staff profiles (5 cold-start 0-pub, 11 published) and 19 queries (8 stratified dev, 11 held_out); Phase 18 formal offline evaluation (not independent faculty annotations).",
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
            "rrfK": RRF_K,
            "weights": WEIGHTS,
            "devCount": len(dev_queries),
            "heldOutCount": len(held_out_queries),
        },
        "timings": {
            "modelLoadMs": model_load_ms,
            "profileBatchEmbedMs": profile_embed_ms,
            "researchBatchEmbedMs": research_embed_ms,
            "queryEmbedMeanMs": round(sum(sorted_lat) / len(sorted_lat), 2),
            "queryEmbedMedianMs": round(sorted_lat[len(sorted_lat) // 2], 2),
            "queryEmbedMaxMs": round(sorted_lat[-1], 2),
        },
        "devWeightSweep": dev_weight_sweep,
        "devMetrics": dev_summary,
        "heldOutMetrics": held_out_summary,
        "overallMetrics": overall,
        "coldStartVsPublished": {
            "coldStartFocused": {m: summarize_metrics(cold_start_queries, m) for m in methods},
            "publishedResearchFocused": {m: summarize_metrics(published_queries, m) for m in methods},
        },
        "categoryBreakdownsMrr": {
            "knownPerson": subset_mrr({"known_person"}),
            "conventional": subset_mrr({"conventional"}),
            "semanticAndInterdisciplinary": subset_mrr({"semantic_paraphrase", "interdisciplinary"}),
            "coldStartZeroPub": subset_mrr({"cold_start", "teaching", "experience"}),
            "structuredFilter": subset_mrr({"structured_filter"}),
        },
        "queries": per_query_results,
    }

    results_dir = base_dir / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(report, indent=2) + "\n"
    (results_dir / "latest-staff-search-eval.json").write_text(payload, encoding="utf-8")
    (results_dir / "phase18-staff-search-results.json").write_text(payload, encoding="utf-8")

    with (results_dir / "phase18-staff-search-ablation.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow([
            "split", "method", "precisionAt5", "precisionAt10",
            "recallAt5", "recallAt10", "mrr", "ndcgAt5", "ndcgAt10", "hitRateAt5", "noMatchAccuracy",
        ])
        for split_label, summary_map in [("held_out", held_out_summary), ("dev", dev_summary), ("overall", overall)]:
            for m_key in methods:
                s = summary_map[m_key]
                writer.writerow([
                    split_label, m_key, s["precisionAt5"], s["precisionAt10"],
                    s["recallAt5"], s["recallAt10"], s["mrr"], s["ndcgAt5"], s["ndcgAt10"],
                    s["hitRateAt5"], s["noMatchAccuracy"],
                ])

    print(payload)
    manager.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
