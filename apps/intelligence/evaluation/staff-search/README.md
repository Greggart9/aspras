# Phase 15 Pilot Retrieval Evaluation — Academic Staff Search

This directory contains a reproducible pilot evaluation suite comparing four academic staff retrieval strategies on the exact same fictional university dataset using the real pretrained `sentence-transformers/all-MiniLM-L6-v2` model:

1. **Conventional text baseline** — Exact replica of Phase 11 AND-token matching + exact-name & field weights.
2. **Profile semantic only** — `ACADEMIC_PROFILE` cosine similarity retrieval (`>= 0.25`).
3. **Research semantic only** — `STAFF_RESEARCH_EXPERTISE` cosine similarity retrieval (`>= 0.25`).
4. **Hybrid (Weighted RRF + exact-name priority)** — `0.50` profile semantic + `0.25` research semantic + `0.25` conventional, `k = 60`, exact normalized full-name priority tier.

## Dataset

- `profiles.json` — 16 fictional academic staff profiles across 5 faculties, including **5 cold-start staff with zero verified publications**.
- `queries.json` — 19 queries spanning all 11 Phase 15 query categories (known-person, conventional, semantic paraphrase, teaching, qualification, experience, research, interdisciplinary, cold-start, no-match, and structured-filter).
- `relevance-judgments.json` — Independently authored graded (`0..3`) relevance judgments with written rationales.

## Running the evaluation

```bash
apps/intelligence/.venv/bin/python apps/intelligence/evaluation/staff-search/evaluate.py
```

Or from the monorepo root:

```bash
pnpm intelligence:eval:staff-search
```

## Scope note

This is a **pilot retrieval evaluation** on fictional academic staff data designed to verify that hybrid search improves semantic/paraphrase/interdisciplinary/cold-start discovery while preserving known-person precision and structured filter correctness. Formal institutional evaluation with expanded datasets belongs to Phase 18.
