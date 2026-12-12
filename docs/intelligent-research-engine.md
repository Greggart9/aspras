# ASPRAS Intelligent Research Engine & Academic Profile Intelligence Foundation

This document describes the Phase 13 intelligence engine implemented across Python FastAPI (`apps/intelligence`), Express (`apps/api`), and PostgreSQL 16 with `pgvector`.

---

## 1. Purpose & Alignment with the Approved Research Topic

ASPRAS implements **Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System** around three pillars:

1. **Academic Staff Profiling** (Primary foundation).
2. **Research and Research Analytics** (Enriching pillar).
3. **Intelligence** (Enabling capability starting in Phase 13).

The intelligence engine is explicitly **staff-first**: academic staff without verified publications remain fully eligible for `ACADEMIC_PROFILE` semantic representations when their profiles contain meaningful specialization, biography, qualification, teaching, or professional experience information. Verified publications enrich the ecosystem through separate `PUBLICATION` and `STAFF_RESEARCH_EXPERTISE` representations.

---

## 2. Architecture & Responsibility Boundaries

```text
Next.js (apps/web :3000)
   │  REST (/api/v1)
   ▼
Express (apps/api :4000)  ──► PostgreSQL 16 + pgvector (:5432)
   │  Internal HTTP (X-Internal-Secret)
   ▼
Python FastAPI (apps/intelligence :8000)
```

- **Express (`apps/api`)** owns authentication, authorization, privacy eligibility, verified-publication enforcement, canonical text serialization, SHA-256 content hashing, durable job orchestration (`intelligence_jobs`), `pgvector` persistence, and stale-inference guards.
- **Python FastAPI (`apps/intelligence`)** owns deterministic text preprocessing, token-aware chunking, Sentence Transformer model lifecycle management, float32 embedding inference, L2 normalization, cosine similarity, and validated vector aggregation.
- Python **never** accesses PostgreSQL directly, **never** writes application state, and is **never** exposed directly to Next.js or public browsers.

---

## 3. Selected Embedding Model, Revision & Limitations

| Property | Value |
| --- | --- |
| Model identifier | `sentence-transformers/all-MiniLM-L6-v2` |
| Resolved immutable revision | `1110a243fdf4706b3f48f1d95db1a4f5529b4d41` |
| Embedding dimensions | `384` |
| Maximum sequence length | `256` word pieces |
| Normalization policy | L2 unit-normalized (`normalized = true`) |
| Safe weights | `model.safetensors` (`trust_remote_code = False`) |
| Baseline inference device | `cpu` (optional `auto` / `mps` fallback supported) |
| Preprocessing / representation versions | `v1` / `v1` |
| Tested Python stack (`apps/intelligence/.venv`) | Python `3.9.6` (`arm64`), `sentence-transformers 5.1.2`, `torch 2.8.0`, `transformers 4.57.6`, `scikit-learn 1.6.1`, `numpy 2.0.2`, `fastapi 0.128.8`, `pydantic 2.13.5`, `safetensors 0.7.0`, `huggingface_hub 0.36.2` |

### Selection Rationale
- Pretrained sentence-level semantic representations with practical local CPU inference speed (`~7 ms` warm single-text).
- Fixed 384-dimensional vectors compatible with cosine similarity and PostgreSQL `pgvector` (`vector(384)`).
- Zero recurring paid API costs and reproducible local academic evaluation.

### Documented Limitations
- Predominantly English-language training distribution.
- 256-token sequence window requires explicit chunking for long abstracts and biographies.
- Potential domain-specific retrieval errors and bias; formal retrieval accuracy has **not** yet been evaluated (deferred to Phase 18).
- Embeddings reflect self-declared profile text or verified publication text and do not measure academic competence or research quality.

---

## 4. Local Model Preparation

Prepare the model explicitly (never downloaded automatically on every request):

```bash
pnpm intelligence:prepare-model
```

[scripts/prepare_model.py](../apps/intelligence/scripts/prepare_model.py) downloads `model.safetensors` and tokenizer/config files (skipping unused ONNX/OpenVINO/legacy `.bin` exports), loads with `local_files_only=True` and `trust_remote_code=False`, verifies 384-d finite unit-norm output, and records the resolved revision in gitignored `apps/intelligence/data/model-metadata.json`.

---

## 5. Text Preprocessing, Canonical Representations & Privacy

### 5.1 Deterministic Preprocessing
Implemented in [text_preprocessor.py](../apps/intelligence/app/services/text_preprocessor.py):
- Unicode `NFKC` normalization, zero-width and control character stripping, whitespace collapsing.
- Preserves capitalization, academic terminology, meaningful punctuation, and sentence boundaries (no aggressive stopword removal or stemming).
- Rejects empty/whitespace-only inputs (`EMPTY_TEXT`) and oversized documents (`INPUT_TOO_LARGE`).

### 5.2 Privacy-Safe Source Boundaries
Only Express-approved fields enter embeddings. Passwords, password hashes, tokens, private `staffCode`, institutional emails, office locations, photographs, `PublicationReview` notes/reasons, and unverified (`DRAFT`/`PENDING`/`REJECTED`) publications are **strictly excluded**.

### 5.3 Three Distinct Representation Types
Implemented in [intelligence.representations.ts](../apps/api/src/modules/intelligence/intelligence.representations.ts):

1. **`ACADEMIC_PROFILE`** (`AcademicStaff`): Built deterministically from `specializations`, `biography`, `qualifications`, `teachingInterests`, `coursesTaught`, `experiences`, `achievements`, and confirmed active `declaredResearchInterests` (canonically sorted, omitting empty fields). Eligible for `STAFF` + `ACTIVE` + `isProfilePublic = true` regardless of publication count. Profiles with no substantive content return `sufficient = false` (no zero/fabricated vectors).
2. **`PUBLICATION`** (`Publication`, `status = VERIFIED` only): Built from `title`, `abstract`, and deduplicated author-provided `keywords`, with `contextPrefix = "Title: <title>"`.
3. **`STAFF_RESEARCH_EXPERTISE`** (`AcademicStaff`): Combines distinct `VERIFIED` co-authored/authored publication embeddings (`PublicationAuthor`) and confirmed active `StaffResearchInterest` representations:
   - Distinct compatible verified publication vectors are mean-aggregated and L2-normalized.
   - When both verified publications and declared interests exist, they are combined via a documented provisional engineering weighting of **70% verified publications / 30% declared research interests**, then re-normalized.
   - Cold-start staff with zero verified publications use declared interests only (`evidenceKind = "DECLARED_INTERESTS_ONLY"`). Missing compatible publication embeddings are tracked in `evidenceMetadata` (`partialEvidence = true`) and queued automatically.

---

## 6. Token-Aware Chunking, Normalization, Similarity & Aggregation

- **Token-aware chunking** ([text_chunker.py](../apps/intelligence/app/services/text_chunker.py)): Uses the actual model tokenizer, accounts for special tokens (`[CLS]`/`[SEP]`), targets `220` content tokens with `32`-token overlap (bounded to `max_chunks = 32`), preserves a capped title/specialization context prefix on continuation chunks, and never silently truncates overflow text. Multi-chunk documents are combined via token-weighted mean of L2-normalized chunk vectors and re-normalized.
- **Cosine similarity** ([similarity_service.py](../apps/intelligence/app/services/similarity_service.py)): `cosine(A, B) = dot(A, B) / (norm(A) * norm(B))`, theoretical range `[-1, 1]` (not a probability or percentage), rejecting mismatched dimensions, NaN/Inf, and zero vectors.
- **Vector aggregation** ([aggregation_service.py](../apps/intelligence/app/services/aggregation_service.py)): Mean and validated non-negative weighted mean with final L2 unit normalization, enforcing exact model ID and revision compatibility before combining vectors.

---

## 7. FastAPI Internal Endpoints & Security

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Local | Process liveness & `model_loaded` flag |
| `GET` | `/ready` | Local | Model readiness (`200` when loaded, `503` otherwise) with model ID/revision/dimension/device |
| `GET` | `/internal/v1/model/info` | `X-Internal-Secret` | Loaded model metadata and installed package versions |
| `POST` | `/internal/v1/embeddings` (and `/batch`) | `X-Internal-Secret` | Bounded batch embedding generation (max `16` items, body limit `512 KB`, `run_in_threadpool` + semaphore concurrency bound) |
| `POST` | `/internal/v1/similarity` | `X-Internal-Secret` | Validated pairwise cosine similarity |
| `POST` | `/internal/v1/embeddings/aggregate` | `X-Internal-Secret` | Model-checked weighted vector aggregation |

Authentication uses constant-time `hmac.compare_digest` on `X-Internal-Secret` ([security.py](../apps/intelligence/app/core/security.py)). Internal credentials are server-to-server only and never placed in `NEXT_PUBLIC_*` variables or logged.

---

## 8. Express Integration & PostgreSQL `pgvector` Persistence

- **Express client** ([intelligence.client.ts](../apps/api/src/integrations/intelligence.client.ts)): Applies `X-Internal-Secret`, enforces bounded timeouts (`INTELLIGENCE_REQUEST_TIMEOUT_MS = 30000`), validates Zod schemas, checks model ID, optional pinned revision, dimension `384`, finite numbers, and unit normalization, and classifies transient (`TIMEOUT`, `UNREACHABLE`, `MODEL_NOT_READY`, 502/503/504) vs. permanent errors (`UNAUTHORIZED`, `INCOMPATIBLE_MODEL`, `INVALID_INPUT`).
- **Schema & Migrations**:
  - [20261301000000_phase13_intelligence_foundation/migration.sql](../apps/api/prisma/migrations/20261301000000_phase13_intelligence_foundation/migration.sql) & [20261301000001_phase13_intelligence_constraints/migration.sql](../apps/api/prisma/migrations/20261301000001_phase13_intelligence_constraints/migration.sql).
  - Extends `research_embeddings` with `ACADEMIC_PROFILE` / `STAFF_RESEARCH_EXPERTISE`, `model_revision`, `preprocessing_version`, `representation_version`, `normalized`, `status` (`EmbeddingStatus`), `content_hash`, `source_generation`, `chunk_count`, `evidence_metadata`, `generated_at`, `research_embeddings_source_xor_check`, and partial unique indexes on `(publication_id, source_type, model, model_revision, representation_version)` and `(staff_id, source_type, model, model_revision, representation_version)`.
  - Adds `intelligence_jobs` with `intelligence_jobs_pending_dedup_idx` (`WHERE status = 'PENDING'`).
- **Parameterized `pgvector` repository** ([vector.repository.ts](../apps/api/src/modules/intelligence/vector.repository.ts)): Uses safe Prisma `$queryRaw` / `$executeRaw`, exact cosine distance retrieval via `1 - (vector <=> $query::vector(384))`, and prefers exact search over speculative ANN indexes for the single-university MVP baseline.

---

## 9. Durable Orchestration, Freshness, Stale Guards & Privacy

Implemented in [intelligence.orchestrator.ts](../apps/api/src/modules/intelligence/intelligence.orchestrator.ts) and [intelligence.worker.ts](../apps/api/src/modules/intelligence/intelligence.worker.ts):

- **Claiming & Leases**: Claims pending jobs with `FOR UPDATE SKIP LOCKED`, bounded attempts (`INTELLIGENCE_MAX_ATTEMPTS`), exponential backoff, and automatic expired-lease recovery. Database transactions are **never** held open during model inference.
- **Stale Inference & Privacy Revocation Protection**: Immediately before persisting any vector, the worker re-fetches the authoritative database record, re-verifies eligibility (`isProfilePublic && ACTIVE` or `status === VERIFIED`), and recomputes the canonical SHA-256 `contentHash`. If eligibility was revoked mid-flight, active vectors are cleared (`INELIGIBLE`, `vector = NULL`) and the job is `CANCELLED` (`STALE_INELIGIBLE`). If source content mutated mid-flight, the stale vector is discarded (`STALE_RESULT`) and a fresh pending job ensures the newer version wins.
- **Lifecycle Triggers**:
  - Relevant profile edits (`biography`, `specializations`, `teachingInterests`, `qualifications`, `courses`, `experiences`, `achievements`, `researchInterests`) mark affected representations `STALE` and enqueue deduplicated jobs.
  - Photograph uploads/removals, password changes, and email/office visibility toggles do **not** trigger regeneration.
  - Disabling `isProfilePublic` or deactivating a staff account immediately invalidates staff embeddings (`INELIGIBLE`, `vector = NULL`) and cancels pending staff jobs without touching verified `PUBLICATION` embeddings.
  - Publication verification (`VERIFIED`) enqueues a `PUBLICATION` job post-commit; once ready, eligible internal authors automatically receive `STAFF_RESEARCH_EXPERTISE` refresh jobs.
- **Outage Resilience**: Profile CRUD, publication verification, and conventional `/staff` + `/publications` search remain 100% operational when Python is offline; jobs remain durable and retry once Python recovers.

---

## 10. CLI Commands

```bash
pnpm intelligence:prepare-model              # Download & verify safetensors MiniLM model locally
pnpm intelligence:smoke                      # Run 6-domain semantic smoke suite + local latency report
pnpm test:intelligence                       # Run full Python pytest suite (unit, API, real model)
pnpm intelligence:status                     # Print safe JSON processing & coverage diagnostics
pnpm intelligence:backfill -- --dry-run      # Preview missing/stale eligible work without writes
pnpm intelligence:backfill -- --limit=20     # Execute bounded backfill (pubs -> profiles -> expertise)
pnpm intelligence:worker                     # Run continuous durable PostgreSQL worker loop
pnpm intelligence:worker -- --once           # Drain currently pending jobs and exit
```

---

## 11. Observed Smoke-Test & Local Performance Results

Measured on **macOS `arm64`, Python `3.9.6`, CPU**, model `sentence-transformers/all-MiniLM-L6-v2` (`revision: 1110a243fdf4706b3f48f1d95db1a4f5529b4d41`):

### Semantic Smoke Results (6/6 passed)
| Domain | Related Cosine | Unrelated Cosine | Margin |
| --- | --- | --- | --- |
| Software Engineering | `0.5358` | `0.0438` | `+0.4920` |
| Education | `0.4717` | `-0.0254` | `+0.4972` |
| Renewable Energy | `0.5623` | `-0.0358` | `+0.5981` |
| Public Health | `0.5932` | `-0.1932` | `+0.7864` |
| Environmental Science | `0.5413` | `0.0086` | `+0.5327` |
| Academic Staff Profiling (Cold-Start, 0 pubs) | `0.3319` | `0.0478` | `+0.2841` |

### Local Timings & Cross-Language Consistency
- Model cold load: `3054.99 ms` (smoke runner) / `3499.74 ms` (uvicorn eager boot)
- Cold single short text: `23.31 ms`; warm single short text (5 reps avg): `7.08 ms`
- Long text (`3,510` chars, `3` token chunks): `32.72 ms`
- Batch inference: `16.53 ms` (`12` texts), `13.91 ms` (`6` texts)
- End-to-end 4 real-model jobs (Express → FastAPI → PostgreSQL `pgvector`): `204.57 ms`
- Exact `pgvector` `<=>` cosine retrieval: `1.84 ms`
- Cross-language Python vs. PostgreSQL `pgvector` cosine delta: `2.81e-8` and `4.95e-8` (within `1e-5` tolerance)

---

## 12. Integration Roadmap for Phases 14–18

- **Phase 14 (Intelligent Research Classification)**: Implemented ([intelligent-research-classification.md](intelligent-research-classification.md)). Reuses `sentence-transformers/all-MiniLM-L6-v2` (`384`-d), durable `IntelligenceJob` orchestration, and verified `PUBLICATION` embeddings for multi-label taxonomy classification (`ResearchAreaEmbedding`, `PublicationClassificationRun`), MMR extractive keyword suggestions (`PublicationKeywordSuggestion`), and human-in-the-loop review confirmation.
- **Phase 15 (Intelligent Academic Staff & Expertise Search)**: Implemented ([intelligent-academic-staff-search.md](intelligent-academic-staff-search.md)). Combines filtered `ACADEMIC_PROFILE` (`0.50`) and `STAFF_RESEARCH_EXPERTISE` (`0.25`) exact `pgvector` retrieval BEFORE `LIMIT` with the Phase 11 conventional baseline (`0.25`) via Weighted RRF (`k=60`) and exact normalized full-name priority, with evidence-grounded match explanations and graceful outage fallback.
- **Phase 16 (Research Collaborator Recommendations)**: Implemented ([intelligent-collaborator-recommendations.md](intelligent-collaborator-recommendations.md)). Reuses stored compatible `ACADEMIC_PROFILE` and `STAFF_RESEARCH_EXPERTISE` `pgvector` vectors directly from PostgreSQL without requiring live Python inference, combined with Jaccard declared-interest and confirmed-area similarity, verified `PublicationAuthor` co-authorship integrity, strict `STAFF` session authorization, and evidence-grounded explanations.
- **Phase 17 (Research Analytics)**: Will aggregate verified publications, classifications, and collaboration graphs without treating embedding similarity scores or readiness counts as academic quality metrics.
- **Phase 18 (Academic Evaluation)**: Will formally benchmark conventional (Phases 11–12) vs. hybrid semantic retrieval (`Precision@K`, `Recall@K`, `MRR`) using the exact-search `pgvector` baseline preserved here.
