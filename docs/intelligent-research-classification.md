# ASPRAS Intelligent Research Classification & Keyword Extraction

This document describes the Phase 14 semantic multi-label research classification, extractive keyword generation, controlled taxonomy administration, human-in-the-loop review workflow, and public/academic staff profile integrations across Python FastAPI (`apps/intelligence`), Express (`apps/api`), PostgreSQL 16 + `pgvector`, and Next.js (`apps/web`).

---

## 1. Objective & Alignment with the Approved Research Topic

ASPRAS implements **Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**:
1. **Academic Staff Profiling** (Primary foundation).
2. **Research and Research Analytics** (Enriching pillar).
3. **Intelligence** (Enabling capability).

Phase 14 reuses the Phase 13 embedding engine (`sentence-transformers/all-MiniLM-L6-v2`, `384` dims, revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`) to suggest controlled research taxonomy categories and extractive descriptive keywords for **verified** university publications. Human administrator confirmation is mandatory before suggestions enter public publication records or publication-derived academic staff research profiles.

---

## 2. Controlled Research Taxonomy & Versioning

- **Schema** ([schema.prisma](../apps/api/prisma/schema.prisma)): Extends `ResearchArea` with normalized `aliases String[]` and adds a dedicated `ResearchAreaEmbedding` table (`vector(384)`, unique per `(area_id, model, model_revision, representation_version)`) so `ResearchEmbedding`'s staff/publication XOR constraint remains unweakened.
- **Seeded Taxonomy**: 18 multidisciplinary development categories with academic descriptions and related terminology aliases in [seed.ts](../apps/api/prisma/seed.ts) (idempotent; never overwrites administrator edits).
- **Category Representation** ([taxonomy.representations.ts](../apps/api/src/modules/intelligence/taxonomy.representations.ts)):
  ```text
  Research area: <Name>.
  Description: <Description>
  Related topics: <Sorted deduplicated aliases>.
  ```
  Requires a meaningful description (`>= 15` chars) to participate in classification.
- **Taxonomy Versioning (`computeTaxonomyVersion`)**: Deterministic SHA-256 fingerprint (`tax-<16hex>`) over sorted active classifiable `(id, contentHash)` pairs. Updating a category name, description, aliases, or active status automatically advances `taxonomyVersion`, marks that category's embedding `STALE`, marks unreviewed classification runs `STALE`, and **preserves** confirmed human decisions and historical `StaffResearchInterest` / `PublicationResearchArea` records.
- **Lifecycle**: Archiving sets `isActive = false`, invalidates the category's vector (`INELIGIBLE`, `vector = NULL`), and excludes it from future suggestions without deleting historical records.

---

## 3. Semantic Multi-Label Classification Methodology

Implemented in [classification_service.py](../apps/intelligence/app/services/classification_service.py) and exposed at `POST /internal/v1/classification` (`X-Internal-Secret`):

1. Reuses the verified publication's Phase 13 `384`-d normalized `PUBLICATION` embedding (`Title` + `Abstract` + optional author keywords; never review notes or private staff data).
2. Verifies exact `modelId`, `modelRevision`, and `taxonomyVersion` compatibility across all active classifiable `ResearchAreaEmbedding` vectors.
3. Computes exact cosine similarity (`[-1, 1]`, an uncalibrated semantic relevance score — **never** a probability) against every active classifiable category.
4. Sorts descending by similarity (tie-break by `areaId`), applies the configurable threshold and `maxLabels` (`3` default), and returns `MATCHED` or `NO_MATCH` (explicit abstention — never forces a random or generic category).
5. **Threshold Configuration**: The initial provisional threshold of `0.45` produced `1.000` precision but high abstention (`0.75` on held-out pilot data) on `all-MiniLM-L6-v2` cross-length publication-to-category comparisons. A validation-split-only sweep (`0.25..0.45`) selected `0.30..0.40`; Express defaults to `INTELLIGENCE_CLASSIFICATION_THRESHOLD=0.35` (configurable).

---

## 4. Extractive Keyword Generation & MMR Diversification

Implemented in [keyword_candidates.py](../apps/intelligence/app/services/keyword_candidates.py), [mmr_service.py](../apps/intelligence/app/services/mmr_service.py), and [keyword_extraction_service.py](../apps/intelligence/app/services/keyword_extraction_service.py), exposed at `POST /internal/v1/keywords/extract`:

- **Source-grounded candidate generation**: Deterministic 1–3 word n-grams extracted strictly within sentence boundaries from verified `title` and `abstract`, filtering stopwords, numeric-only tokens, and generic academic filler while preserving meaningful short acronyms (`AI`, `ML`, `IoT`, `NLP`, `DNA`, `GIS`, etc.), bounded to `maxCandidates = 48`.
- **Semantic relevance ranking**: Encodes candidate phrases with the already-loaded `all-MiniLM-L6-v2` model and ranks by cosine similarity to the publication vector.
- **Maximal Marginal Relevance (MMR)**:
  $$\text{MMR}(c) = \lambda \cdot \text{sim}(c, d) - (1 - \lambda) \cdot \max_{s \in S} \text{sim}(c, s)$$
  Default $\lambda = 0.7$ (`INTELLIGENCE_KEYWORDS_MMR_LAMBDA`), max `8` extracted phrases (`INTELLIGENCE_KEYWORDS_MAX`).
- **Provenance separation**: Original author-provided `Publication.keywords` are never overwritten. Extracted phrases persist in `PublicationKeywordSuggestion` (`source = MODEL_GENERATED`, `decision = PENDING | ACCEPTED | REJECTED`).

---

## 5. Database Models, Human Review & Concurrency

Migrations:
- [20261401000000_phase14_research_classification/migration.sql](../apps/api/prisma/migrations/20261401000000_phase14_research_classification/migration.sql)
- [20261401000001_phase14_classification_constraints/migration.sql](../apps/api/prisma/migrations/20261401000001_phase14_classification_constraints/migration.sql)

Models:
- `ResearchAreaEmbedding`: `vector(384)` category embeddings with model/revision/hash tracking.
- `PublicationClassificationRun`: Auditable run record storing `sourceContentHash`, `model`, `modelRevision`, `taxonomyVersion`, `similarityThreshold`, `maxSuggestedLabels`, `keywordConfig`, `status`, optimistic `reviewRevision`, `reviewedAt`, `reviewedById`, `reviewNote`.
- `PublicationClassificationSuggestion`: Immutable original model `similarityScore` & `rank` per `(runId, areaId)` alongside `decision`.
- `PublicationKeywordSuggestion`: Immutable extracted `phrase`, `normalizedPhrase`, `relevanceScore`, `rank`, `source`, and `decision`.
- `PublicationResearchArea`: Authoritative effective publication-to-area relation (`isConfirmed = true` for `MANUAL` and confirmed `MODEL` entries), linked back to `classificationRunId`, `confirmedById`, `confirmedAt`.

### Concurrency & Stale Protection
- **Automatic post-verification flow**: When a verified publication's Phase 13 `PUBLICATION` embedding completes, the orchestrator automatically enqueues `PUBLICATION_CLASSIFICATION` on the existing durable `IntelligenceJob` queue (non-blocking; verification succeeds even if Python is down).
- **Stale inference guard**: Before persisting a classification run, Express re-verifies `Publication.status === VERIFIED`, `sourceContentHash`, and live `taxonomyVersion`, discarding `STALE_DISCARDED` runs if source or taxonomy mutated mid-flight.
- **Human review concurrency**: `POST /api/v1/admin/publications/:id/intelligence/review` requires `ADMIN` role and enforces optimistic locking on `expectedReviewRevision` (`409 CLASSIFICATION_REVIEW_CONFLICT` on concurrent edits), preserving original model scores/predictions for Phase 18 evaluation.

---

## 6. Express & Frontend Integration

### Express Endpoints
- `GET /api/v1/admin/research-areas` — Taxonomy list with embedding status, confirmed publication counts, and declared staff interest counts (`ADMIN`).
- `POST /api/v1/admin/research-areas`, `PATCH /api/v1/admin/research-areas/:id`, `PATCH /api/v1/admin/research-areas/:id/status`, `POST /api/v1/admin/research-areas/sync-embeddings` (`ADMIN`).
- `GET /api/v1/admin/publications/:id/intelligence`, `POST /api/v1/admin/publications/:id/intelligence/reprocess`, `POST /api/v1/admin/publications/:id/intelligence/review` (`ADMIN`).
- `GET /api/v1/publications/me/:id/intelligence` — Read-only confirmed status, research areas, and accepted keywords for authorized staff submitters/co-authors (no private review notes or pending suggestions).

### UI Enhancements (All 26 Approved MVP Routes Preserved)
- `/admin/settings` ([admin/settings/page.tsx](../apps/web/src/app/(admin)/admin/settings/page.tsx)): Adds a **Research taxonomy** tab ([research-taxonomy-manager.tsx](../apps/web/src/features/research/components/research-taxonomy-manager.tsx)).
- `/admin/publications/[id]` ([admin-publication-review.tsx](../apps/web/src/features/publications/components/admin-publication-review.tsx)): Adds the **Intelligent research classification** review panel ([intelligent-classification-panel.tsx](../apps/web/src/features/publications/components/intelligent-classification-panel.tsx)).
- `/publications/[id]` ([public-publication-detail.tsx](../apps/web/src/features/publications/components/public/public-publication-detail.tsx)): Displays confirmed research areas (both `MANUAL` and `MODEL`-confirmed) and separates **Author-provided keywords** from **Confirmed extracted keywords**.
- `/staff/[id]` ([public-staff-profile.tsx](../apps/web/src/features/staff/components/public/public-staff-profile.tsx)): Displays **Publication-derived research areas** ([publication-derived-research-areas.tsx](../apps/web/src/features/staff/components/public/publication-derived-research-areas.tsx)) with accurate distinct verified publication counts per category, strictly separated from declared specializations, teaching interests, and declared research interests.

---

## 7. CLI Commands

```bash
pnpm intelligence:taxonomy-sync               # Generate/refresh active ResearchArea embeddings
pnpm intelligence:classification-status       # Inspect taxonomy, runs, and pending suggestion counts
pnpm intelligence:classify-backfill -- --dry-run --limit=10
pnpm intelligence:classify-backfill -- --limit=20
```

---

## 8. Pilot Evaluation & Local Performance Results

Measured on **macOS `arm64`, Python `3.9.6`, CPU**, `sentence-transformers/all-MiniLM-L6-v2` (`1110a243fdf4706b3f48f1d95db1a4f5529b4d41`):

### Pilot Multi-Label Classification (`evaluation/classification/evaluate.py`, fictional pilot-v1)
- Validation-only threshold sweep (`n=4`): `0.45` achieved `microF1 = 0.5714` (`microRecall = 0.40`); `0.30..0.40` achieved `microF1 = 1.0000` (`microPrecision = 1.0`, `microRecall = 1.0`).
- Held-out pilot split (`n=8`) at validation-selected threshold (`0.30`):
  - **Semantic (`all-MiniLM-L6-v2`)**: `microPrecision = 1.0000`, `microRecall = 0.7500`, `microF1 = 0.8571`, `abstentionRate = 0.0` (vs. `0.2857` micro-F1 at initial provisional `0.45`).
  - **Lexical name+alias baseline**: `microPrecision = 1.0000`, `microRecall = 0.5833`, `microF1 = 0.7368`, `abstentionRate = 0.125`.
  - **Observed limitation**: On interdisciplinary ML+domain abstracts, specific domain categories scored higher than broad `Artificial Intelligence`, confirming why human manual additions remain necessary.

### Pilot Keyword Extraction (`evaluation/keywords/evaluate.py`, `n=4`, `topK=6`)
- `sourceGroundedRate = 1.0000` and `duplicateRate = 0.0000` across all three methods.
- Exact-string normalized F1: TF-IDF `0.1363`, Embedding-only `0.2272`, Embedding+MMR (`lambda=0.7`) `0.1818`. Qualitative inspection confirmed MMR reduced redundant near-duplicate n-grams (e.g., 4 stormwater variants collapsed to distinct concepts), while exact-string matching underestimated semantically valid multi-word phrases (e.g., `"Community Immunization Coverage"` vs reference `"immunization coverage"`). Alphanumeric noise tokens in raw titles can occasionally appear as candidates if not cleaned.

### Measured Local Timings
- Syncing 18 taxonomy category embeddings via FastAPI + `pgvector`: `346.70 ms`
- Single publication cosine classification across 18 categories: `0.99 ms`
- Single publication keyword extraction (48 candidates + MMR): `43.14 ms`
- Full post-verification pipeline (`PUBLICATION` embedding → `PUBLICATION_CLASSIFICATION` → `STAFF_RESEARCH_EXPERTISE`): `133.33 ms`

---

## 9. Integration Boundaries for Phases 15–18

- **Phase 15 (Semantic Search)**: Implemented ([intelligent-academic-staff-search.md](intelligent-academic-staff-search.md)). Incorporates confirmed `PublicationResearchArea` (including optional `publicationResearchAreaId` filtering) and confirmed extracted keywords into evidence-grounded match explanations alongside Phase 13 `ACADEMIC_PROFILE` / `STAFF_RESEARCH_EXPERTISE` vectors while preserving exact-name conventional search and excluding pending/rejected suggestions.
- **Phase 16 (Collaborator Recommendations)**: Implemented ([intelligent-collaborator-recommendations.md](intelligent-collaborator-recommendations.md)). Combines shared confirmed `PublicationResearchArea` Jaccard overlap (`0.10`) with declared research interests (`0.20`) and Phase 13 `ACADEMIC_PROFILE` / `STAFF_RESEARCH_EXPERTISE` semantic similarity (`0.70` semantic core), while strictly excluding pending/rejected suggestions and unverified publications.
- **Phase 17 (Research Analytics)**: Official area distributions and interdisciplinary metrics will read exclusively from `isConfirmed = true` classifications on `VERIFIED` publications.
- **Phase 18 (Academic Evaluation)**: Original unedited `PublicationClassificationSuggestion` scores and ranks are preserved in PostgreSQL for independent benchmark evaluation.
