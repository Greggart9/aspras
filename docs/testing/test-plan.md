# ASPRAS Phase 18 Test Plan

## 1. Purpose and Scope

This document defines the quality assurance, security validation, integration verification, accessibility audit, and academic evaluation plan for **ASPRAS (Intelligent-based University Academic Staff Profiling and Research Analytics System)** across Phases 00–18.

Evaluation and test execution spans all three architectural pillars:
1. **Academic Staff Profiling (Primary Foundation)**: Organizational hierarchy (faculties/departments), official staff provisioning and status lifecycle, 8-section self-managed academic profiles, public directory privacy/visibility gates, and natural-language + conventional staff discovery.
2. **Research and Research Analytics (Supporting Pillar)**: Publication drafting, multi-authorship, duplicate prevention, administrative verification/rejection workflows, review audit trails, individual/institutional research analytics, and formula-safe CSV exports.
3. **Intelligence (Enabling Pillar)**: Pretrained `sentence-transformers/all-MiniLM-L6-v2` embeddings, `pgvector` cosine retrieval, multi-label research area classification with human review, MMR keyword extraction, hybrid academic staff search, and content-based collaborator recommendations.

## 2. Verification Environments and Tooling

- **Web Application (`@aspras/web`)**: Next.js 15.5.29 production server (`next start`), React 19, TypeScript, Tailwind CSS v4, `node --experimental-strip-types --test`, `playwright-core` `1.66.0` driving local Google Chrome (`159.0.8154.59`), and `axe-core` `4.14.1`.
- **API Application (`@aspras/api`)**: Node.js `v22.14.0`, Express 5, TypeScript, Prisma `6.19.0`, `node --import tsx --test` (plus `node --experimental-test-coverage` for V8 code coverage).
- **Database**: Native PostgreSQL 16 with `pgvector` extension, dedicated isolated integration database `aspras_test` (with all 16 Prisma migrations deployed).
- **Intelligence Service (`apps/intelligence`)**: Python `3.9.6`, FastAPI `0.128.8`, `pytest` `8.4.2`, `scikit-learn` `1.6.1`, `sentence-transformers` `5.1.2`, `torch` `2.8.0` running offline against cached `sentence-transformers/all-MiniLM-L6-v2` (`1110a243fdf4706b3f48f1d95db1a4f5529b4d41`).

## 3. Test Pyramid and Suite Inventory

| Layer | Suite / Command | Scope | Execution Target |
| :--- | :--- | :--- | :--- |
| Static Analysis | `pnpm typecheck`, `pnpm lint`, `pnpm db:validate` | Strict TypeScript, ESLint, Prisma schema validation | All workspace packages |
| Unit & Service Logic | `pnpm --filter @aspras/api test`, `pnpm --filter @aspras/web test`, `pnpm test:intelligence` | Business rules, completeness, analytics math, hybrid RRF, security helpers, Python chunking/MMR | Node & Python test runners |
| Security & AuthZ | `pnpm test:security` (`apps/api/tests/security-and-authz.test.ts`, `apps/web/tests/security.test.mjs`) | 5-role matrix, IDOR/ownership, restricted fields, CSRF, headers, open-redirect blocking | Express HTTP + Next.js helpers |
| Live PostgreSQL & Race Conditions | `TEST_DATABASE_URL=... pnpm --filter @aspras/api test:db` | `pgvector`, FK constraints, privacy revocation, analytics reconciliation, 4 concurrent race conditions (Tests #1–#18) | PostgreSQL 16 (`aspras_test`) |
| Browser E2E, WCAG 2.2 AA & Responsive | `pnpm test:e2e` (`tests/e2e/phase18-browser.mjs`) | 26 approved MVP routes, `/dev/*` prod 404, auth flows, sign-out, `axe-core`, `375px–1440px` overflow | Real Chrome + production stack |
| Performance & Load | `pnpm benchmark` (`scripts/benchmark-phase18.ts`) | FastAPI timings, 10-rep API latencies, 1/5/10 concurrent users, `EXPLAIN (ANALYZE, BUFFERS)` | Isolated local stack (`aspras_test`) |
| Offline ML/IR Benchmarks | `INTELLIGENCE_LOCAL_FILES_ONLY=true pnpm evaluate:all` | Smoke suite + Experiments A–D (Classification, Keywords, Staff Search, Collaborators) | Local MiniLM model |

## 4. Acceptance Gates

1. Zero test failures across API unit/HTTP/security, live PostgreSQL integration, Web unit/security, and Python pytest suites.
2. Zero production runtime vulnerabilities reported by `pnpm audit --prod`.
3. All 26 approved MVP routes operational; `/dev/design-system` and `/dev/layouts` return HTTP `404` under production `next start`.
4. Zero `axe-core` WCAG 2.2 AA violations across representative public, authentication, staff, and administrator views, and zero horizontal overflow across `375px`, `768px`, `1024px`, `1280px`, and `1440px`.
5. Zero hardcoded hex color values in `apps/web/src` outside allowed exceptions.
6. Explicit separation of automated machine-verified outcomes from pending independent human ground-truth validation and pending human usability evaluation (`0` human participants collected).
