# ASPRAS Development Progress

Last updated: Phase 00–10 Product Alignment, Audit, and Corrective Implementation.

## Completed & Aligned Phases

| Milestone | Key Deliverables | Automated Verification | Live Runtime / Manual Status |
| --- | --- | --- | --- |
| **Phase 00** — Foundation | Monorepo (`apps/web`, `apps/api`, `apps/intelligence`), 26 approved MVP routes, health endpoints | Passing | Verified |
| **Phase 01** — Design System | Centralized `globals.css` semantic tokens, typography, accessible surfaces | Passing | Verified |
| **Phase 02** — Component Library | Reusable shadcn/ui primitives, form wrappers, DataTable, StatCard, feedback components | Passing | Verified |
| **Phase 03** — Layouts & Navigation | Shared Public, Auth, Staff, and Admin layouts, responsive navigation, breadcrumbs | Passing (6/6 web nav tests) | Verified |
| **Phase 04** — Database & Backend Foundation | Prisma schema, PostgreSQL + `pgvector` config, Express 5 middleware/errors/validation | Passing (`db:validate`, `api test`) | Live PostgreSQL **BLOCKED** (Docker unavailable on host) |
| **Phase 05** — Authentication & Authorization | Argon2id, opaque `HttpOnly` sessions, single-use tokens, CSRF, rate limiting, email adapter | Passing (HTTP integration tests) | Live DB & Chrome E2E **BLOCKED** |
| **Phase 06** — Faculty & Department Management | Case-insensitive org uniqueness, row-locked Express CRUD, `/admin/departments` | Passing (HTTP integration tests) | Live DB & Chrome E2E **BLOCKED** |
| **Phase 07** — Academic Staff Management | Atomic User+AcademicStaff provisioning, invitations, deactivation/revocation, `/admin/staff*` | Passing (HTTP integration tests) | Live DB & Chrome E2E **BLOCKED** |
| **Phase 08** — Academic Staff Profile | Self-service `/staff/me*`, `sharp` WebP photo processing, qualifications, research interests, privacy controls | Passing (HTTP integration tests) | Live DB & Chrome E2E **BLOCKED** |
| **Phase 09** — Research Publication Management | Draft/Submit/Verify/Reject lifecycle, duplicate checks, authorship, `/dashboard/publications*`, `/admin/publications*` | Passing (HTTP integration tests) | Live DB & Chrome E2E **BLOCKED** |
| **Phase 10** — Public Homepage | Public `/api/v1/public/home`, privacy-gated photo delivery, server-rendered `/` | Passing (HTTP integration tests) | Live DB & Chrome E2E **BLOCKED** |
| **Phase 00–10 Product Alignment** | Staff-first realignment: `CourseTaught`, `StaffExperience`, `StaffAchievement`, `specializations`, `teachingInterests`, `websiteUrl`, `officeLocation`, `publicOfficeLocation` migration/APIs; revised 8-section completeness; tabbed `/dashboard/profile`; staff-first homepage with cascading Faculty/Department search & `AcademicStaffCard`; aligned navigation, copy, and docs | Passing (`db:validate`, `db:generate`, `typecheck`, `lint`, `api build`, `api test` 51 pass / 12 DB-skipped, `web test` 6 pass, `web build`, 26 routes preserved, `apps/intelligence` clean) | Live PostgreSQL (`db:deploy`, `db:seed`, `test:db`) & Chrome responsive/E2E **BLOCKED** on host |

## Next Scheduled Phase

- **Phase 11**: Public Academic Staff Directory (`/staff`) and Full Public Academic Staff Profile (`/staff/[id]`), building directly on the aligned `AcademicStaff` model, `AcademicStaffCard`, and `/staff?q=&facultyId=&departmentId=&specialization=&researchArea=` URL contract.
