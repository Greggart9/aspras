# ASPRAS Phase 18 Regression Test Report

## 1. Regression Scope

Following all Phase 18 security hardening (`redirect-safety.ts`, `next.config.ts`, `cors.ts`, `apps/api/package.json`) and UI/accessibility bug fixes (`dashboard-user-menu.tsx`, `dashboard-collaborator-preview.tsx`, `collaborator-recommendation-card.tsx`), the full cross-package regression suite was executed against clean builds.

## 2. Full Verification Matrix

| Check | Scope Covered | Result |
| :--- | :--- | :--- |
| `pnpm db:validate` | Prisma schema syntax & relations | Pass |
| `pnpm db:status` | PostgreSQL migration deployment status | Pass |
| `pnpm typecheck` | `@aspras/web`, `@aspras/api`, `@aspras/shared` strict TypeScript | Pass |
| `pnpm lint` | ESLint across all TypeScript packages & tests | Pass |
| `pnpm build` | Production build (`tsc` API + `next build` Web + shared) | Pass |
| `pnpm test:intelligence` | Python `pytest` (`20/20` incl. real MiniLM model tests) | Pass |
| `pnpm --filter @aspras/api test` | API unit, HTTP, analytics, search, collaborator, intelligence & security suites (`80/80`) | Pass |
| `TEST_DATABASE_URL=... pnpm --filter @aspras/api test:db` | Live PostgreSQL 16 + `pgvector` integration & concurrency suite (`18/18`) | Pass |
| `pnpm --filter @aspras/web test` | Frontend unit & open-redirect/XSS security tests (`14/14`) | Pass |
| `INTELLIGENCE_LOCAL_FILES_ONLY=true pnpm evaluate:all` | Smoke check + Experiments A–D with SHA-256 dataset manifests | Pass |
| `pnpm test:e2e` | Real Chrome E2E (26 MVP routes, `/dev/*` prod 404, auth flows, sign-out, `axe-core`, `375–1440px`) | Pass |
| `pnpm audit --prod` | Production runtime Node dependencies | Pass (0 vulnerabilities) |
| Hex Color Guard (`apps/web/src`) | Verified `globals.css` semantic tokens & `0` hardcoded hex colors in UI code | Pass |
