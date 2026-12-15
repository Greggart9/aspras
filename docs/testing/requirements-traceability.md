# ASPRAS Requirements Traceability Matrix

| ID | Pillar / Capability | Implementation Modules | Automated Verification Evidence | Status |
| :--- | :--- | :--- | :--- | :--- |
| REQ-01 | Institutional Hierarchy (Faculties & Departments) | `apps/api/src/modules/{faculties,departments}/*`, `/admin/departments` | `organization.test.ts`, DB Tests #7–#8, Chrome E2E `/admin/departments` | Verified |
| REQ-02 | Staff Account Provisioning, Activation & Status Lifecycle | `apps/api/src/modules/{auth,staff}/*`, `/admin/staff*`, `/activate-account` | `auth.test.ts`, `staff.test.ts`, DB Tests #4, #6, #8, #18 | Verified |
| REQ-03 | Self-Managed Academic Profile (8 Sections + Photo Upload) | `apps/api/src/modules/staff/profile*`, `/dashboard/profile` | `profile.test.ts`, `security-and-authz.test.ts` (403 restricted fields, bad SVG 400), DB Test #9 | Verified |
| REQ-04 | Public Profile Privacy & Field-Level Confidentiality | `public-eligibility.ts`, `profile.mapper.ts`, `/dashboard/settings` | `profile.test.ts`, `public-staff.test.ts`, DB Tests #3, #12, #15, #16 | Verified |
| REQ-05 | Public Homepage, Staff Directory & Profile Discovery | `apps/api/src/modules/public/*`, `/`, `/staff`, `/staff/[id]` | `public-homepage.test.ts`, `public-staff.test.ts`, Chrome E2E + `axe-core` | Verified |
| REQ-06 | Publication Lifecycle (Draft, Submit, Verify, Reject, Duplicates) | `apps/api/src/modules/publications/*`, `/dashboard/publications*`, `/admin/publications*` | `publications.test.ts`, DB Tests #5, #10, #11, #18, Chrome E2E | Verified |
| REQ-07 | Public Verified Publication Directory & Citation Export | `public.repository.ts`, `reference-formatter.ts`, `/publications`, `/publications/[id]` | `public-publications.test.ts`, `web` unit tests, Chrome E2E | Verified |
| REQ-08 | Research Embedding Pipeline (`all-MiniLM-L6-v2` + `pgvector`) | `apps/intelligence`, `intelligence.orchestrator.ts`, `vector.repository.ts` | `pytest` (`test_real_model.py`, `test_api_integration.py`), DB Test #13 | Verified |
| REQ-09 | Intelligent Multi-Label Classification & Extractive Keywords | `classification_service.py`, `keyword_extraction_service.py`, `classification.service.ts` | `test_classification_and_keywords.py`, DB Tests #14, #18, Experiment A & B | Verified |
| REQ-10 | Hybrid Semantic Academic Staff Search & Explanations | `hybrid-ranking.ts`, `match-explanation.service.ts`, `public.service.ts` | `search.unit.test.ts`, DB Test #15, Experiment C, `pnpm benchmark` | Verified |
| REQ-11 | Collaborator Recommendations (Cold-Start & Cross-Unit) | `collaborators.service.ts`, `/dashboard/collaborators` | `collaborators.unit.test.ts`, DB Test #16, Experiment D | Verified |
| REQ-12 | Individual & Institutional Analytics + Safe CSV Exports | `apps/api/src/modules/analytics/*`, `/dashboard`, `/dashboard/analytics`, `/admin`, `/admin/analytics` | `analytics.unit.test.ts`, DB Test #17, Chrome E2E | Verified |
| REQ-13 | Opaque Session Auth, 5-Role Authorization, CSRF & Open-Redirect Defense | `authenticate.ts`, `authorize.ts`, `csrf.ts`, `middleware.ts`, `redirect-safety.ts` | `auth.test.ts`, `security-and-authz.test.ts`, `apps/web/tests/security.test.mjs`, Chrome E2E | Verified |
| REQ-14 | Accessibility (WCAG 2.2 AA) & Responsive Layout (`375px–1440px`) | `globals.css`, `dashboard-user-menu.tsx`, `dashboard-collaborator-preview.tsx` | `tests/e2e/phase18-browser.mjs` (`axe-core` + 5 viewports) | Verified |
| REQ-15 | Human Usability & Independent Expert Ground-Truth Studies | `docs/evaluation/usability/*`, `docs/evaluation/limitations.md` | Protocol/templates ready; `0` human participants collected | Pending Human Study |
