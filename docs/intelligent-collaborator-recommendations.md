# Intelligent Research Collaborator Recommendations (Phase 16)

## 1. Objective and Alignment with the Approved Research Topic

ASPRAS (**Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**) rests on three pillars:

1. **Academic Staff Profiling** — primary product foundation (`AcademicStaff` is the central entity).
2. **Research and Research Analytics** — enriching scholarly pillar.
3. **Intelligence** — enabling discovery capability.

Phase 16 implements a **hybrid content-based collaborator recommendation system** that helps authenticated active academic staff discover potentially relevant colleagues across departments and faculties using comprehensive academic profile information, declared research interests, and verified research contributions — including **cold-start academic staff with zero verified publications**.

ASPRAS does **not** use collaborative filtering (no fabricated interaction histories or synthetic click matrices), does **not** implement social networking/messaging/collaboration requests, and does **not** predict interpersonal compatibility or guaranteed collaboration success.

---

## 2. Authorization, Subject Identity, and Candidate Eligibility

- **Authenticated subject**: Strictly resolved server-side from `req.auth.user.id` (`authenticate` + `authorize(Role.STAFF)`). Client-supplied `staffId` parameters are ignored.
  - Anonymous requests -> `401 AUTHENTICATION_REQUIRED`.
  - Administrator accounts without a `STAFF` role -> `403 ACCESS_DENIED`.
  - Inactive or invited accounts -> denied by session policy.
- **Candidate eligibility**: Every recommended colleague must satisfy `PUBLIC_ACADEMIC_STAFF_WHERE` (`isProfilePublic = true`, `User.role = STAFF`, `User.status = ACTIVE`) and `candidate.id !== subject.id`. Private, inactive, invited, and administrator accounts are strictly excluded.
- **Self-exclusion**: Enforced at candidate retrieval (SQL `s.id <> $subjectId`), candidate fusion, and final ranking/pagination.
- **Private recommendation subject policy**: If an authenticated staff member disables `isProfilePublic`, ASPRAS does **not** flip their visibility or persist public-discovery embeddings. Instead, it runs the **conventional metadata-overlap fallback** comparing their authorized declared research interests, specializations, and confirmed publication research areas against eligible public candidates, returning `effectiveMethod: "conventional_fallback"` and `availability: "CONVENTIONAL_FALLBACK"`.

---

## 3. Hybrid Content-Based Methodology and Mathematical Formulation

Implemented in [recommendation-ranking.ts](../apps/api/src/modules/collaborators/recommendation-ranking.ts), [jaccard.ts](../apps/api/src/modules/collaborators/jaccard.ts), and [recommendation-configuration.ts](../apps/api/src/modules/collaborators/recommendation-configuration.ts) (`methodologyVersion: "hybrid-content-v1"`):

### 3.1 Signals & Transformations
1. **Research expertise semantic similarity (`w = 0.40`)**: Cosine similarity between compatible `READY` `STAFF_RESEARCH_EXPERTISE` vectors, transformed via $S = \max(0, \text{cosineSimilarity}) \in [0, 1]$ (non-finite or out-of-range values rejected). Threshold: `0.25`.
2. **Academic profile semantic similarity (`w = 0.30`)**: Cosine similarity between compatible `READY` `ACADEMIC_PROFILE` vectors, transformed via $S = \max(0, \text{cosineSimilarity}) \in [0, 1]$. Independent of publication count. Threshold: `0.25`.
3. **Shared declared research interests (`w = 0.20`)**: Jaccard set similarity $J(A, B) = |A \cap B| / |A \cup B|$ over distinct confirmed manual `ResearchArea` IDs. Distinguishes available non-overlap (`available: true, score: 0`) from empty/missing sets (`available: false, score: null` — never `1.0`).
4. **Shared confirmed research areas (`w = 0.10`)**: Jaccard set similarity over distinct confirmed active `PublicationResearchArea` IDs from `VERIFIED` authored publications only (`DRAFT`/`PENDING`/`REJECTED` publications and pending/rejected suggestions excluded).

### 3.2 Missing-Signal Normalization (Validated Refinement)
When all four signals are present, the score equals the exact complete heuristic:
$$R = 0.40 \cdot s_{\text{research}} + 0.30 \cdot s_{\text{profile}} + 0.20 \cdot j_{\text{declared}} + 0.10 \cdot j_{\text{confirmed}}$$

During pilot validation (`apps/intelligence/evaluation/collaborators/`), normalizing all four signals over one shared denominator (`sum(available w_i)`) caused single-channel cold-start candidates (missing `research`, `declared`, and `confirmed`, denominator `0.30`) to inflate above stronger multi-signal published interdisciplinary matches (where disjoint taxonomy sets contributed `0` to denominator `1.00`), dropping pilot MRR from `0.9500` to `0.7667`.

**Adopted refinement**:
- Available-weight normalization is applied strictly within the **continuous semantic core** (`0.70` total budget: `0.40` research + `0.30` profile), preserving any available zero/low semantic similarity in the semantic denominator (fetched via `computeExactStaffVectorSimilarities()` in SQL for all merged live candidates so available zeros are never dropped!).
- Sparse structured overlap signals (`0.20` declared interests + `0.10` confirmed areas) add directly without shrinking the denominator when empty:
  $$R = \left(\frac{\sum_{i \in \text{availSem}} w_i \cdot s_i}{\sum_{i \in \text{availSem}} w_i}\right) \cdot 0.70 + 0.20 \cdot j_{\text{declared}} + 0.10 \cdot j_{\text{confirmed}}$$
- When all four signals are available, this produces the exact complete formula (`0.625` for fixture `0.8, 0.6, 0.5, 0.25`), while eliminating cold-start score inflation (raising pilot Hybrid MRR to `0.9500`, Precision@5 to `0.4400`, nDCG@5 to `0.8458`, and Cross-Faculty MRR to `1.0000`).

### 3.3 Minimum Relevance & Deterministic Ordering
- Requires `availableWeight > 0`, `positiveSignalCount >= 1` (at least one semantic channel `>= 0.25` OR non-empty structured overlap), and `combinedScore >= 0.22` (`minCombinedScore`).
- Deterministic tie-breaking: `combinedScore DESC`, `positiveSignalCount DESC`, `availableWeight DESC`, `bestSemanticSimilarity DESC`, `lastName ASC`, `firstName ASC`, `staffId ASC`.
- **Never** ranks by verified publication count, academic rank, or profile completeness.

---

## 4. Candidate Retrieval, Exact `pgvector`, and Recorded Co-Authorship

- **Stored-vector reuse (Python-independent retrieval)**: Express retrieves the subject's compatible `READY` `ACADEMIC_PROFILE` and `STAFF_RESEARCH_EXPERTISE` vectors directly from PostgreSQL `research_embeddings` (`getStaffReadyEmbeddingVectors()`), enforcing exact `model`, `model_revision`, `representation_version`, `status = 'READY'`, and non-null vectors. Live Python FastAPI availability is **not** required to serve recommendations from existing compatible vectors.
- **Pre-`LIMIT` filtered retrieval**: `findNearestFilteredPublicStaffEmbeddings()` and `findStructuredOverlapCandidateIds()` enforce `PUBLIC_ACADEMIC_STAFF_WHERE`, self-exclusion (`s.id <> $subjectId`), all category constraints (`new`, `previous_coauthors`, `cross_department`, `cross_faculty`), and all structured filters (`facultyId`, `departmentId`, `rank`, `specialization`, `researchArea`, `publicationResearchAreaId`) in SQL **BEFORE** `LIMIT` (`candidateLimit = 100` provisional default; `candidateLimit + 1` detects truncation truthfully).
- **Recorded co-authorship** ([coauthorship.service.ts](../apps/api/src/modules/collaborators/coauthorship.service.ts)): Counts distinct shared `VERIFIED` `Publication.id` records where both subject and candidate appear in `PublicationAuthor.staffId`. Excludes unverified publications, duplicate author rows, submission-only ownership, and external authors. Co-authorship is used as contextual evidence and category filtering (`new` vs. `previous_coauthors`), **not** as an automatic ranking bonus.
- **In-flight privacy protection**: Final candidate hydration (`hydrateEligibleCandidates()`) re-applies `PUBLIC_ACADEMIC_STAFF_WHERE` at response construction time, and responses carry `Cache-Control: private, no-store`.

---

## 5. Evidence-Grounded Match Explanations and Availability States

- Implemented in [recommendation-evidence.service.ts](../apps/api/src/modules/collaborators/recommendation-evidence.service.ts): emits up to 4 typed items (`SHARED_DECLARED_INTEREST`, `SHARED_CONFIRMED_RESEARCH_AREA`, `RELATED_SPECIALIZATION`, `RELATED_TEACHING`, `PREVIOUS_COAUTHORSHIP`, `RELATED_ACADEMIC_PROFILE`, `RELATED_RESEARCH_EXPERTISE`) alongside a separate `relationship` descriptor (`sameDepartment`, `sameFaculty`, `sharedVerifiedPublicationCount`).
- Raw similarity scores, percentages, vectors, hidden email/office/staffCode, unverified publications, and rejected Phase 14 suggestions are never exposed. Cold-start zero-publication candidates never receive fabricated publication evidence.
- **Availability states**: `AVAILABLE`, `LIMITED_EVIDENCE`, `REPRESENTATIONS_PENDING`, `CONVENTIONAL_FALLBACK`, `INSUFFICIENT_PROFILE_INFORMATION`, `NO_RELEVANT_CANDIDATES`.

---

## 6. Express API and Staff Dashboard Integration

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/staff/me/collaborators` | `STAFF` | Personalized recommendations with `category`, `facultyId`, `departmentId`, `rank`, `specialization`, `researchArea`, `publicationResearchAreaId`, `page`, `limit` (`Cache-Control: private, no-store`, rate-limited `60 req/min` per staff user outside `NODE_ENV=test`) |
| `GET` | `/api/v1/staff/me/collaborators/filters` | `STAFF` | Authorized public directory filter options (`Cache-Control: private, no-store`) |

- **`/dashboard/collaborators`**: Full personalized collaborator discovery experience (`RecommendationContext`, `RecommendationCategoryTabs`, `CollaboratorFilters`, `CollaboratorAvailabilityNotice`, `CollaboratorRecommendationCard` with `"Why you're matched"` & `/staff/[id]` links, `CollaboratorEmptyState`, manual `Refresh recommendations`, URL-synced filters without embedding subject ID, and `userId`-scoped TanStack Query keys).
- **`/dashboard`**: Integrates a modest 3-card `DashboardCollaboratorPreview` alongside quick links to `/dashboard/profile`, `/dashboard/publications`, and `/dashboard/settings` (full analytics reserved for Phase 17).
- All **26** approved MVP routes and centralized `globals.css` semantic tokens are preserved (`0` hardcoded hex colors).

---

## 7. Pilot Evaluation Results (`all-MiniLM-L6-v2`, CPU, macOS `arm64`)

Run reproducibly via `pnpm intelligence:eval:collaborators` (`apps/intelligence/evaluation/collaborators/`):
- **Population**: 16 fictional university academic staff profiles across 5 faculties (5 cold-start 0-pub staff), 10 evaluation subjects (3 cold-start 0-pub subjects), independently authored graded (`0..3`) relevance judgments.

| Method | Precision@5 | Recall@5 | MRR | nDCG@5 | HitRate@5 | Subject Cov | Candidate Cov | Cold-Start MRR | Cross-Dept MRR | Cross-Faculty MRR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Conventional metadata overlap | 0.0400 | 0.0750 | 0.2000 | 0.1280 | 0.2000 | 0.2000 | 0.1250 | 0.0000 | 0.1000 | 0.1429 |
| Academic Profile Semantic (`>= 0.25`) | 0.4200 | 0.8250 | 0.9500 | 0.8037 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.9333 | 0.8810 |
| Research Expertise Semantic (`>= 0.25`) | 0.2400 | 0.4083 | 0.6000 | 0.4699 | 0.6000 | 0.7000 | 0.5625 | 0.0000 | 0.5000 | 0.7143 |
| **Hybrid (`hybrid-content-v1`)** | **0.4400** | **0.8500** | **0.9500** | **0.8458** | **1.0000** | **1.0000** | **0.9375** | **1.0000** | **0.8500** | **1.0000** |

**Measured local performance (macOS `arm64`, PostgreSQL 16 + `pgvector 0.8.7`)**:
- Pilot per-subject ranking (16 profiles): mean **`1.282 ms`**, median **`1.436 ms`**, max **`1.523 ms`**.
- Live E2E HTTP `GET /api/v1/staff/me/collaborators` (5 warm reps on `aspras_test`): **`10.48 – 12.45 ms`** (median **`11.09 ms`**), continuing cleanly with **`degraded: false`** when Python FastAPI is offline.

**Observed limitations & Phase 17/18 boundaries**:
- On `staff-11` (Database Systems), a cold-start Software Engineering colleague (`staff-12`) ranked `#1` ahead of `staff-13` (Applied Statistics `#2`) due to shared computing profile vocabulary (`MRR = 0.5`).
- Semantic relatedness measures topical alignment, not guaranteed real-world collaboration success or availability.
- **Phase 17 boundary**: Recommendation scores are never treated as academic quality metrics, and recommended potential collaborators are never counted as existing research collaborators in institutional analytics.
- **Phase 18 boundary**: Pilot metrics on fictional profiles are not final research findings; formal institutional evaluation and threshold calibration belong to Phase 18.
