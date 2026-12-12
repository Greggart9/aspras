# ASPRAS Phase 00–16 technical audit

**12 December 2026 · Ready to begin Phase 17 after the additive migration is applied to the environment running the updated code.** The core architecture supports the staff-first product. This review used isolated PostgreSQL databases and fictional records. Deployment verification remains a separate milestone.

## Findings and fixes

| Severity | Finding | Fix |
| --- | --- | --- |
| High | Public JSON-LD inserted editable profile and publication strings into HTML without script-safe escaping. | Centralized JSON-LD serialization for the three public pages. Added a round-trip regression test. [Next.js JSON-LD guidance](https://nextjs.org/docs/app/guides/json-ld) |
| High | The taxonomy and classification UI read Express response envelopes as domain objects. Taxonomy rendering failed after a successful HTTP response. | Unwrapped the existing API responses. Verified taxonomy loading and human review of real model outputs in Chrome. |
| High | An expired intelligence worker could write output or overwrite another attempt's job status. Backfills could claim unrelated jobs. | Renewed and checked leases by worker and attempt, fenced writes inside transactions, and scoped backfill claims to their own jobs. Publication vector persistence and downstream enqueue now commit together. |
| High | Stale classification runs could still be confirmed. A revised rejection left the previously accepted area effective, and explicit reprocess requests could reuse an existing run. | Added live content and taxonomy checks to review, made rejection withdraw the result from that run, and made reprocess intent durable. The UI keeps manual edits available when suggestions are stale. |
| Medium | Model revision metadata could differ from the snapshot loaded. The FastAPI byte limit depended on a length header. | Loaded one resolved MiniLM snapshot with safetensors and recorded its commit. Enforced the byte limit on received bodies, including streamed requests. |
| Medium | Applied Prisma constraint and index names drifted from the schema. Some pages overran narrow viewports or required duplicate SSR and hydration fetches. | Mapped existing database names, corrected card and loading layouts, fixed list markup and small search controls, and reused request-scoped server data where possible. |

## Verification

- `pnpm test` passed **118 tests** with zero skips. This includes 89 API tests, of which 16 used PostgreSQL, 9 web tests, and 20 Python tests with real MiniLM inference. `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm db:validate`, and `git diff --check` passed. Prisma reported no schema drift and `pnpm audit --prod` reported no known production dependency vulnerabilities.
- All 16 migrations applied to a fresh test database. The additive migration also applied to an existing Phase 16 test database with seeded records.
- The live pipeline generated **18 taxonomy, 18 publication, 11 academic-profile, and 11 research-expertise vectors** at 384 dimensions. It produced 18 classification runs, including 9 that returned no matching category. Explicit reprocessing generated a new run and preserved the prior confirmed review.
- Chrome exercised the homepage, hybrid staff search and public profiles, the verified-publication directory and detail, taxonomy and classification review, staff authorization, collaborator recommendations, and privacy revocation. Four page layouts passed at 320, 375, 768, 1024, and 1440 px. Targeted axe scans of those pages returned zero violations at 375 and 1440 px.
- The production build served the homepage and live hybrid search, redirected guests from protected routes, and excluded both development showcases.
- With FastAPI offline, intelligent staff search returned standard results with fallback metadata. Stored-vector collaborator recommendations continued to return hybrid results.
- The four fictional pilot evaluations were rerun with `all-MiniLM-L6-v2` at commit `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`. Held-out classification micro-F1 was **0.8571**. Keyword MMR output was **100% source-grounded** with exact-string F1 **0.1818**. Hybrid staff search MRR was **1.0000** and collaborator Precision@5 was **0.4400**. These are pilot results on fictional datasets.

## Files changed

| Area | Files |
| --- | --- |
| Database and API | [Prisma schema](../apps/api/prisma/schema.prisma), [reprocess migration](../apps/api/prisma/migrations/20261401000002_classification_reprocess_intent/migration.sql), [classification service](../apps/api/src/modules/intelligence/classification.service.ts), [job orchestrator](../apps/api/src/modules/intelligence/intelligence.orchestrator.ts), [job types](../apps/api/src/modules/intelligence/intelligence.types.ts), [vector repository](../apps/api/src/modules/intelligence/vector.repository.ts), [database tests](../apps/api/tests/database.integration.test.ts) |
| Intelligence | [FastAPI app](../apps/intelligence/app/main.py), [model manager](../apps/intelligence/app/core/model_manager.py), [request limits](../apps/intelligence/app/core/request_limits.py), [model preparation](../apps/intelligence/scripts/prepare_model.py), [HTTP integration tests](../apps/intelligence/tests/test_api_integration.py), [real model test](../apps/intelligence/tests/test_real_model.py) |
| Web structured data | [Homepage](../apps/web/src/app/(public)/page.tsx), [staff profile page](../apps/web/src/app/(public)/staff/[id]/page.tsx), [publication detail page](../apps/web/src/app/(public)/publications/[id]/page.tsx), [JSON-LD serializer](../apps/web/src/lib/json-ld.ts), [serializer test](../apps/web/tests/json-ld.test.mjs) |
| Web intelligence and directories | [Intelligence API client](../apps/web/src/services/research-intelligence.service.ts), [classification panel](../apps/web/src/features/publications/components/intelligent-classification-panel.tsx), [staff directory](../apps/web/src/features/staff/components/public/public-staff-directory.tsx), [staff query hooks](../apps/web/src/features/staff/hooks/use-public-staff.ts), [publication directory](../apps/web/src/features/publications/components/public/public-publication-directory.tsx), [publication query hooks](../apps/web/src/features/publications/hooks/use-public-publications.ts) |
| Web layout and accessibility | [Academic staff card](../apps/web/src/components/public/academic-staff-card.tsx), [loading state](../apps/web/src/components/shared/loading-state.tsx), [homepage staff section](../apps/web/src/features/home/components/explore-academic-staff-section.tsx), [homepage statistics](../apps/web/src/features/home/components/institutional-statistics.tsx) |
| Documentation | [Architecture](architecture.md), [development progress](development-progress.md), and this audit report |

## Remaining verification

Full cross-browser and assistive-technology testing, production hosting and email delivery, and representative institutional-scale load and relevance evaluation remain open. The local Python environment emits a LibreSSL compatibility warning from urllib3. The real inference tests ran successfully from the cached model.
