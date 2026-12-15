# ASPRAS Phase 18 Functional Test Results

## 1. Execution Summary

All automated test suites across `@aspras/api`, `@aspras/web`, live PostgreSQL 16 (`aspras_test`), and `apps/intelligence` (`pytest`), plus real Google Chrome end-to-end verification, were executed during Phase 18 and passed with **0 failures**.

| Suite | Command | Passed | Failed | Skipped | Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| API Unit, HTTP & Security | `pnpm --filter @aspras/api test` | 80 | 0 | 18 | Skipped 18 are `database.integration.test.ts` when `TEST_DATABASE_URL` is unset |
| Live PostgreSQL Integration | `TEST_DATABASE_URL=... pnpm --filter @aspras/api test:db` | 18 | 0 | 0 | Runs Tests #1–#18 against real PostgreSQL 16 + `pgvector` on `aspras_test` |
| Web Unit & Security | `pnpm --filter @aspras/web test` | 14 | 0 | 0 | Analytics query keys, nav matching, citation formatting, redirect & query XSS safety |
| Intelligence Service | `pnpm test:intelligence` | 20 | 0 | 0 | `pytest` unit + integration + real `all-MiniLM-L6-v2` inference (`test_real_model.py`) |
| Browser E2E (`playwright-core`) | `pnpm test:e2e` | All assertions | 0 | 0 | 26/26 MVP routes verified; `/dev/*` prod 404; public/staff/admin/signout journeys pass |

## 2. Backend Code Coverage (`node --experimental-test-coverage`)

Command: `pnpm test:coverage` (covers all `@aspras/api` unit, HTTP, analytics, search, collaborator, intelligence, and security suites; Prisma DB repository integration is covered separately by `test:db`).

| Metric | Observed Percentage |
| :--- | :---: |
| Line Coverage (overall executed unit/HTTP files) | **74.56%** |
| Branch Coverage (overall executed unit/HTTP files) | **80.62%** |
| Function Coverage (overall executed unit/HTTP files) | **77.53%** |

Representative high-criticality modules in `pnpm test:coverage`:
- `utils/crypto.ts`: `100.00%` lines, `96.43%` branches
- `utils/password.ts`: `99.12%` lines, `92.11%` branches
- `publications/publication-eligibility.ts`: `100.00%` lines, `95.24%` branches
- `search/hybrid-ranking.ts`: `96.48%` lines
- `staff/profile-completeness.ts`: `96.21%` lines, `87.50%` branches
- `routes/index.ts`: `99.42%` lines, `92.06%` branches

## 3. Real Browser E2E Journeys Verified (`tests/e2e/phase18-browser.mjs`)

1. **Production Dev-Route Exclusion**: `/dev/design-system` and `/dev/layouts` returned HTTP `404` under production `next start`.
2. **All 26 Approved MVP Routes**: All public (9), staff portal (8), and admin portal (9) routes loaded cleanly (HTTP `200`) under appropriate roles, with `0` uncaught `pageerror` exceptions.
3. **Authentication Redirects & Role Isolation**: Unauthenticated `/dashboard` and `/admin` redirected (`307`) to `/login?next=...`; signed-in `STAFF` could not enter `/admin`; `ADMIN` interactive sign-out revoked session and re-visiting `/admin` redirected to `/login`.
4. **Public Staff Discovery**: Navigating `/staff?q=...` matched active public staff fixture while excluding private/inactive accounts.
