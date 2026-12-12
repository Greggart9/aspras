# Intelligent Academic Staff and Expertise Search (Phase 15)

## 1. Purpose and Staff-First Positioning

ASPRAS (**Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**) is organized around three pillars:

1. **Academic Staff Profiling** — primary product foundation (`AcademicStaff` is the central entity).
2. **Research and Research Analytics** — enriching pillar.
3. **Intelligence** — enabling capability applied directly to academic staff discovery in Phase 15.

Phase 15 introduces natural-language semantic and hybrid academic staff search on top of the Phase 11 conventional baseline, Phase 13 embedding/pgvector foundation, and Phase 14 research classification & keyword extraction pipeline. Visitors can discover academic staff by name, specialization, qualifications, courses taught, teaching interests, academic/professional experience, declared research interests, and verified research contributions — including **cold-start academic staff with zero verified publications**.

ASPRAS does **not** use a conversational chatbot, paid external AI APIs, or external vector databases.

---

## 2. Architecture and Service Boundaries

```text
Next.js (apps/web)
  │  GET /api/v1/public/staff?q=...&mode=intelligent|standard&...
  ▼
Express API (apps/api)
  ├─ 1. Validate query (Zod, max 300 chars) & check org/directory preconditions
  ├─ 2. Preprocess query deterministically (NFKC, strip control/zero-width chars, collapse whitespace)
  ├─ 3. POST /internal/v1/embeddings (X-Internal-Secret, bounded timeout 5000ms, 0 retries)
  │        ▼
  │     Python FastAPI (apps/intelligence) — sentence-transformers/all-MiniLM-L6-v2 (384-d, L2-normalized)
  ├─ 4. Parallel filtered retrieval on PostgreSQL 16 + pgvector:
  │     ├─ Channel A: Conventional text search (Phase 11 baseline + exact normalized full-name detection)
  │     ├─ Channel B: Filtered ACADEMIC_PROFILE pgvector cosine search (>= 0.25, BEFORE LIMIT)
  │     └─ Channel C: Filtered STAFF_RESEARCH_EXPERTISE pgvector cosine search (>= 0.25, BEFORE LIMIT)
  ├─ 5. Weighted Reciprocal Rank Fusion (RRF) + exact normalized full-name priority tier
  ├─ 6. Live public eligibility re-verification & safe public card hydration
  └─ 7. Deterministic evidence-grounded match explanations ("Why this staff member matches")
```

- Next.js never calls FastAPI or PostgreSQL directly.
- FastAPI never accesses PostgreSQL directly; it remains stateless inference-only.
- Visitor search queries are **never logged** in plain text and **never persisted** in PostgreSQL.

---

## 3. Search Modes and Empty-Query Behavior

`GET /api/v1/public/staff` supports `mode=standard` (default) and `mode=intelligent`:

- **Empty query (`!q`)**: Both `standard` and `intelligent` modes browse eligible public academic staff directly with active filters and **never invoke Python FastAPI**. Returns `effectiveMode: "standard"`, `fallbackUsed: false`, `countType: "exact_matches"`.
- **Standard search (`mode=standard`)**: Preserves the exact Phase 11 conventional AND-token search baseline intact and unweakened so visitors retain literal lexical search and Phase 18 can compare both modes fairly.
- **Intelligent search (`mode=intelligent` with non-empty `q`)**: Runs real query embedding + 3-channel filtered hybrid retrieval + Weighted RRF + evidence-grounded match explanations. Returns `effectiveMode: "intelligent"`, `countType: "retrieved_candidates"`, and `candidatePoolTruncated`.

---

## 4. Hybrid Ranking Formula and Cold-Start Preservation

Implemented in `apps/api/src/modules/search/hybrid-ranking.ts` with versioned defaults in `apps/api/src/modules/search/search-configuration.ts` (`methodologyVersion: "hybrid-rrf-v1"`):

$$\mathrm{RRF}(d) = \sum_{i \in C(d)} \frac{w_i}{k + \mathrm{rank}_i(d)}$$

| Channel | Weight ($w_i$) | Threshold | Role |
|---|---:|---:|---|
| `ACADEMIC_PROFILE` semantic | `0.50` | `0.25` (cosine) | Primary staff-first channel covering specialization, bio, qualifications, teaching, courses, experience, achievements, and declared interests |
| `STAFF_RESEARCH_EXPERTISE` semantic | `0.25` | `0.25` (cosine) | Enriching channel aggregating verified publication vectors (`0.70`) and declared research interests (`0.30`) |
| Conventional text baseline | `0.25` | score `> 0` | Lexical precision for names, course codes, acronyms, departments, and literal phrases |

- **RRF constant**: `k = 60` (`INTELLIGENCE_SEARCH_RRF_K`).
- **Candidate pool per channel**: `60` (`INTELLIGENCE_SEARCH_CANDIDATE_LIMIT`).
- **Exact normalized full-name priority tier**: Candidates matching the normalized full name (with or without leading academic title prefix such as `Dr.` or `Prof.`) are placed in `priorityTier = 0` ahead of ordinary fused results (`priorityTier = 1`). This preserves known-person lookup accuracy because personal names are intentionally excluded from `ACADEMIC_PROFILE` embeddings.
- **Cold-start zero-publication preservation**: Missing channels contribute `0` rather than disqualifying the candidate. Because `ACADEMIC_PROFILE` carries the highest weight (`0.50`), cold-start staff with zero verified publications remain strongly rankable without needing a `STAFF_RESEARCH_EXPERTISE` vector.
- **Deduplication and deterministic tie-breaking**: Each `staffId` appears at most once, sorted by `priorityTier ASC`, `rrfScore DESC`, `bestSemanticSimilarity DESC`, `conventionalScore DESC`, `lastName ASC`, `firstName ASC`, `staffId ASC`.

---

## 5. Filtered `pgvector` Retrieval (Pre-LIMIT Invariant)

Implemented in `apps/api/src/modules/intelligence/vector.repository.ts` (`findNearestFilteredPublicStaffEmbeddings`):

- All live eligibility predicates (`s.is_profile_public = TRUE`, `u.role = 'STAFF'`, `u.status = 'ACTIVE'`), embedding compatibility checks (`status = 'READY'`, `vector IS NOT NULL`, exact `model`, exact `model_revision`, exact `representation_version`), similarity threshold (`1 - (vector <=> $query) >= $minSimilarity`), and **all structured filters** (`facultyId`, `departmentId`, `rank`, `specialization`, `researchArea`, `publicationResearchAreaId`) are applied in the SQL `WHERE` clause **BEFORE** `ORDER BY <=> ASC LIMIT`.
- Post-filtering an unfiltered global top-K vector list is explicitly avoided so narrow faculty/department/rank filters never silently drop valid candidates.
- Requests `candidateLimit + 1` rows to detect `candidatePoolTruncated` truthfully.

---

## 6. Privacy, Hidden-Data Protection, and Match Explanations

Implemented in `apps/api/src/modules/search/match-explanation.service.ts`:

- **Hidden-data guarantees**: Neither `standard` nor `intelligent` search ever retrieves or exposes:
  - Private or inactive staff profiles (`isProfilePublic = false`, `status != ACTIVE`, `role != STAFF`).
  - `User.email` (even when `publicEmail = true`), `AcademicStaff.officeLocation`, `AcademicStaff.staffCode`.
  - `DRAFT`, `PENDING`, or `REJECTED` publications.
  - Unconfirmed or `REJECTED` Phase 14 classification suggestions, unconfirmed extracted keywords, or `PublicationClassificationRun.reviewNote` / `PublicationReview` notes.
- **Immediate visibility revocation**: Live `PUBLIC_ACADEMIC_STAFF_WHERE` predicates are enforced in SQL during retrieval AND during hydration, and `Cache-Control: no-store` is set on every public staff response so turning off `isProfilePublic` takes effect immediately before background cleanup finishes.
- **Evidence-grounded match explanations**: Each intelligent search result card may include up to 3 typed `matchEvidence` items (`EXACT_NAME`, `SPECIALIZATION`, `QUALIFICATION`, `TEACHING`, `PROFESSIONAL_EXPERIENCE`, `DECLARED_RESEARCH_INTEREST`, `CONFIRMED_RESEARCH_AREA`, `VERIFIED_PUBLICATION`, `ACADEMIC_PROFILE_SEMANTIC_MATCH`, `RESEARCH_EXPERTISE_SEMANTIC_MATCH`).
  - Raw similarity scores, percentages, and vectors are never exposed.
  - Cold-start zero-publication staff never receive fabricated publication or research-expertise claims.

---

## 7. Graceful Degradation, Fallback, and Rate Limiting

- **Interactive timeout**: `INTELLIGENCE_SEARCH_TIMEOUT_MS=5000` with `maxTransientRetries: 0` so visitors never stall when Python is slow or down.
- **Automatic fallback**: On `UNREACHABLE`, `TIMEOUT`, `MODEL_NOT_READY`, `INCOMPATIBLE_MODEL`, `UNAUTHORIZED`, or HTTP failure, Express falls back to `mode=standard`, returns HTTP `200`, sets:
  ```json
  {
    "requestedMode": "intelligent",
    "effectiveMode": "standard",
    "fallbackUsed": true,
    "fallbackReason": "INTELLIGENCE_UNAVAILABLE",
    "candidatePoolTruncated": false,
    "countType": "exact_matches"
  }
  ```
  and emits **zero** fabricated `matchEvidence`. The frontend displays a truthful notice: *"Intelligent search is temporarily unavailable — Showing standard search results instead."*
- **Targeted rate limiting**: `GET /api/v1/public/staff` applies a dedicated per-IP rate limiter (`30 req/min` default outside `NODE_ENV=test`) **only** when `mode=intelligent` and `q` is non-empty. Standard browsing and `mode=standard` are unaffected.

---

## 8. Frontend Integration (Zero New Routes)

All 26 approved MVP routes remain unchanged. Phase 15 enhances existing public interfaces using semantic design tokens from `apps/web/src/app/globals.css`:

- **Homepage (`/`)**: `AcademicStaffSearch` adds a compact `Standard search` / `Intelligent search` mode selector routing to `/staff?q=...&mode=intelligent` (omitting `mode` when `standard` for clean URLs).
- **Public Academic Staff Directory (`/staff`)**:
  - `StaffSearchMode`: Accessible `radiogroup` toggle between `Standard search` and `Intelligent search`.
  - `SearchExampleQueries`: Clickable natural-language academic expertise queries.
  - `SearchAvailabilityNotice`: Truthful fallback warning banner when `search.fallbackUsed === true`.
  - `StaffMatchExplanation`: `"Why this staff member matches"` evidence block rendered inside `AcademicStaffCard` while preserving academic staff identity as primary.
  - Explicit form submission (no per-keystroke inference), distinct `"Finding relevant academic staff…"` loading copy, truthful `"relevant academic staff found"` count labels when `countType === "retrieved_candidates"`, and a dedicated intelligent no-results state with `"Try standard search"` and `"Browse all academic staff"` actions.

---

## 9. Pilot Retrieval Evaluation Results

Run reproducibly via `pnpm intelligence:eval:staff-search` (`apps/intelligence/evaluation/staff-search/`):

- **Dataset**: 16 fictional university academic staff profiles across 5 faculties (including **5 cold-start zero-publication staff**) and 19 queries across all 11 query categories with graded (`0..3`) relevance judgments.
- **Model**: `sentence-transformers/all-MiniLM-L6-v2` (`1110a243fdf4706b3f48f1d95db1a4f5529b4d41`, 384-d, CPU, macOS arm64).

| Method | Precision@5 | Recall@5 | MRR | nDCG@5 | HitRate@5 | No-Match Acc |
|---|---:|---:|---:|---:|---:|---:|
| Conventional baseline | 0.1059 | 0.4412 | 0.4706 | 0.4581 | 0.4706 | 1.0000 |
| Profile Semantic (`>= 0.25`) | 0.2235 | 0.8824 | 0.8824 | 0.8756 | 0.8824 | 1.0000 |
| Research Semantic (`>= 0.25`) | 0.1765 | 0.6471 | 0.6471 | 0.6373 | 0.6471 | 1.0000 |
| **Hybrid (Weighted RRF + Exact Name)** | **0.2471** | **1.0000** | **1.0000** | **0.9933** | **1.0000** | **1.0000** |

**Category MRR Breakdown**:
- **Known-person**: Conventional `1.0000`, Profile Semantic `0.0000`, Research Semantic `0.0000`, **Hybrid `1.0000`**.
- **Semantic paraphrase & interdisciplinary**: Conventional `0.0000`, Profile Semantic `1.0000`, Research Semantic `1.0000`, **Hybrid `1.0000`**.
- **Cold-start zero-publication (teaching/experience/cold-start)**: Conventional `0.4000`, Profile Semantic `1.0000`, Research Semantic `0.2000`, **Hybrid `1.0000`**.
- **Structured filter**: Conventional `0.5000`, Profile Semantic `1.0000`, Research Semantic `1.0000`, **Hybrid `1.0000`**.

**Measured local latencies (CPU, macOS arm64)**:
- Pilot warm query embedding: mean **`7.27 ms`**, median **`7.11 ms`**, max **`8.61 ms`**.
- Live E2E (`Express → FastAPI → PostgreSQL 16 pgvector`): warm query embed **`9.94 ms`**, filtered `pgvector` query **`0.83 ms`**, total HTTP E2E **`17.01 – 41.55 ms`**.

**Observed limitations & scope note**:
- Precision@5 is naturally bounded around `0.20–0.25` when most queries have 1–2 relevant staff out of 5 slots.
- Broad domain terms (e.g., `"clinical"`, `"modeling"`) can surface tangentially related profiles above the `0.25` threshold behind the top match (observed in `q-09` and `q-12`, producing hybrid `nDCG@5 = 0.9933`).
- These metrics are from a **pilot dataset on fictional profiles**; formal threshold tuning and institutional retrieval evaluation belong to **Phase 18**.
