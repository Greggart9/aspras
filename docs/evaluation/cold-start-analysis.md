# ASPRAS Phase 18 Cold-Start Academic Profiling Analysis

Because **Academic Staff Profiling** is ASPRAS's primary pillar (above publication-only metrics), academic staff members without verified publications (`0` verified publications) must remain fully discoverable in search, eligible for collaborator recommendations, and represented in institutional analytics.

## 1. Empirical Evidence Across Phases 11–18

### A. Smoke Check Cold-Start Profile (`smoke-cases.json`)
- Verified in `apps/intelligence/evaluation/results/latest-smoke-report.json`: the `cold-start-academic-profile` case (zero publications, populated qualifications, teaching interests, and experience) passed semantic separation (`related > unrelated`).

### B. Academic Staff Search on Cold-Start Staff (`Experiment C`)
From `apps/intelligence/evaluation/staff-search/results/phase18-staff-search-results.json` (`coldStartVsPublished.coldStartFocused`, covering queries targeting cold-start `0`-pub staff, teaching, and experience):

| Method | Recall@5 | MRR | nDCG@5 | Hit@5 |
| :--- | :---: | :---: | :---: | :---: |
| `conventional` | `0.4000` | `0.4000` | `0.4000` | `0.4000` |
| `researchSemantic` (pubs + declared interests only) | `0.2000` | `0.2000` | `0.2000` | `0.2000` |
| `profileSemantic` (`ACADEMIC_PROFILE` embedding) | **1.0000** | **1.0000** | **1.0000** | **1.0000** |
| **`hybrid` (Production)** | **1.0000** | **1.0000** | **1.0000** | **1.0000** |

Notice how `researchSemantic` drops to **`0.2000` MRR** on zero-publication/teaching/experience queries, while `profileSemantic` + `hybrid` recover **`1.0000` MRR** by embedding specializations, qualifications, teaching interests, courses taught, biography, and professional experience.

### C. Collaborator Recommendations on Cold-Start Staff (`Experiment D`)
From `apps/intelligence/evaluation/collaborators/results/phase18-collaborators-ablation.csv` (`3` cold-start `0`-pub subjects out of `10`):

| Method | Cold-Start Subject Coverage | Cold-Start MRR |
| :--- | :---: | :---: |
| `conventional` (Jaccard overlap) | `0.0000` | `0.0000` |
| `researchSemantic` | `0.0000` | `0.0000` |
| `profileSemantic` | **1.0000** | **1.0000** |
| **`hybrid` (Production)** | **1.0000** | **1.0000** |

*PostgreSQL Verification (`database.integration.test.ts`)*: Tests #12, #15, and #16 enforce live PostgreSQL eligibility and recommendation ranking for active public academic staff with zero verified publications, and verify that insufficient-profile staff receive structured `INSUFFICIENT_PROFILE_INFORMATION` guidance rather than fabricated suggestions.
