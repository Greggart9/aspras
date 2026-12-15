# ASPRAS Phase 18 Database Integrity Report

## 1. Migration & Schema Verification

- **Prisma Schema**: Validated (`pnpm db:validate` passes).
- **Applied Migrations**: All 16 migrations deployed cleanly on PostgreSQL 16 (`aspras` and `aspras_test`) with `pgvector` extension enabled (`Test #1`).
- **Idempotent Seed (`Test #2`)**: Verified `seedDatabase` runs repeatedly without duplicating faculties, departments, staff, publications, or taxonomy records.

## 2. Referential Integrity, Uniqueness & Concurrency Tests (`database.integration.test.ts` — 18/18 Passing)

| Test Range | Verified Invariants |
| :--- | :--- |
| Tests #1–#6 | `pgvector` extension enabled; seed idempotency; inherited visibility revocation & post-Phase-08 overrides; case-insensitive email and `staffCode` uniqueness; single publication count across multi-author works; atomic session & single-use account token persistence. |
| Tests #7–#11 | Case-insensitive org uniqueness; row-locked concurrent archive vs `createDepartment` and archive vs `createStaff`; atomic research interest replacement and ownership-scoped qualifications; title/DOI duplicate checks beyond batch 1; concurrent DOI uniqueness, submission locking, and single review per revision. |
| Tests #12–#17 | Public homepage & active org eligibility; `pgvector` cosine distance, stale-guard version checks, and failure recovery; Phase 14 taxonomy review concurrency & stale `sourceContentHash`/`taxonomyVersion` protection; Phase 15 filtered `pgvector` retrieval before `LIMIT`; Phase 16 collaborator privacy & in-flight revocation; Phase 17 analytics & CSV reconciliation. |
| **Test #18 (Phase 18 Concurrency Suite)** | Four live simultaneous PostgreSQL race conditions (`Promise.allSettled`): (1) duplicate staff creation (`1` fulfilled, `1` rejected); (2) single-use activation token consumption (`1` ok, `1` already consumed); (3) conflicting simultaneous `VERIFIED` vs `REJECTED` publication review on same `submissionRevision` (`1` fulfilled, `1` rejected); (4) simultaneous classification review on same run and `reviewRevision` (`1` fulfilled, `1` rejected). |

## 3. PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Summary

Measured on `aspras_test` via `scripts/benchmark-phase18.ts` (`apps/intelligence/evaluation/results/phase18-performance.json`):

| Query Pattern | Top Node | Planning (ms) | Execution (ms) | Actual Rows | Shared Hit / Read |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `public_staff_directory_eligible` | `Limit` | `0.520` | `0.047` | `2` | `14` / `0` |
| `pgvector_staff_profile_cosine_distance` | `Limit` | `0.345` | `0.076` | `6` | `55` / `0` |
| `verified_publications_listing` | `Limit` | `0.048` | `0.028` | `19` | `12` / `0` |
| `institutional_analytics_department_breakdown` | `Aggregate` | `0.084` | `0.049` | `7` | `6` / `0` |

Note: At current development dataset scale, PostgreSQL queries execute entirely in shared memory buffers (`0` disk block reads) in sub-millisecond time. Adding dedicated ANN `pgvector` (`hnsw` or `ivfflat`) indexes is recommended when vector row counts scale to institutional production volumes (see `docs/evaluation/performance-results.md`).
