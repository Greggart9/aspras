# Phase 16 Pilot Evaluation — Intelligent Research Collaborator Recommendations

This directory contains a reproducible pilot evaluation suite comparing four academic staff collaborator recommendation strategies on the exact same fictional university staff population (`16` profiles across `5` faculties, including `5` cold-start zero-publication staff and `10` evaluation subjects) using the real pretrained `sentence-transformers/all-MiniLM-L6-v2` model:

1. **Conventional metadata-overlap baseline** — Declared research interests (`0.45`), specializations (`0.35`), and confirmed publication areas (`0.20`), available-weight normalized.
2. **Academic profile semantic only** — `ACADEMIC_PROFILE` cosine similarity (`>= 0.25`).
3. **Research expertise semantic only** — `STAFF_RESEARCH_EXPERTISE` cosine similarity (`>= 0.25`).
4. **Hybrid content-based (`hybrid-content-v1`)** — Research expertise (`0.40`), academic profile (`0.30`), declared research interests (`0.20`), and confirmed research areas (`0.10`), available-weight normalized preserving known zeros, with `minCombinedScore = 0.22`.

## Running the evaluation

```bash
pnpm intelligence:eval:collaborators
```

## Scope note

This is a **pilot evaluation on fictional academic profiles** evaluating recommendation relevance, cold-start coverage, and cross-department/cross-faculty relatedness — NOT predicted real-world collaboration success. Formal institutional evaluation belongs to Phase 18.
