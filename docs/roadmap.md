# Implementation sequence

| Phase | Status | Scope |
| --- | --- | --- |
| 00 — Foundation | Complete | Monorepo scaffold, service health endpoints and frontend placeholders |
| 01 — Design System and Global Styling | Complete | Centralized tokens, accessible starter component styles, responsive foundations and the development showcase |
| 02 — Reusable Component Library | Complete | Reusable primitives, forms, feedback, data tables, charts, and interactive development examples |
| 03 — Application Layouts and Navigation | Complete | Shared public, authentication, staff, and administrator layouts, responsive navigation, breadcrumbs, and route loading/error/not-found states |
| 04 — Database and Backend Foundation | Implemented (pending live PostgreSQL verification) | 12-entity Prisma schema, additive migrations + SQL integrity constraints, idempotent fictional seed, Express 5 API conventions, error handling, validation, pagination, and aligned frontend API client |
| 05 — Authentication and Authorization | Implemented (pending live PostgreSQL & browser E2E verification) | Argon2id password hashing, database-backed opaque `HttpOnly` sessions, single-use activation/reset tokens, CSRF + rate limiting, Resend + dev email adapter, `/api/v1/auth/*`, auth/settings pages, and server-side `/dashboard/*` + `/admin/*` protection |
| 06 — Faculty and Department Management | Implemented (pending live PostgreSQL & browser E2E verification) | Case-insensitive org uniqueness migration, row-locked Express `faculties` & `departments` endpoints (`ADMIN`-protected), summary metrics, `/admin/departments` tabs, server-paginated tables, dialogs, detail sheets, and lifecycle confirmations |
| 07 — Academic Staff Management | Implemented (pending live PostgreSQL & browser E2E verification) | Staff invitation metadata & case-insensitive `staff_code` migration, row-locked Express `/api/v1/staff*` endpoints (`ADMIN`-protected), Phase 05 invitation & session-revocation integration, `/admin/staff`, `/admin/staff/new`, and `/admin/staff/[id]` management workflows |
| 08 — Academic Staff Profile | Implemented (pending live PostgreSQL & browser E2E verification) | Private-by-default profile migration, `/api/v1/staff/me*` & `/api/v1/research/areas`, secure `multer`+`sharp` photograph processing & local storage adapter, ORCID/Google Scholar validation, weighted completeness, ownership-scoped qualifications, atomic research interests, `/dashboard/profile`, and `/dashboard/settings` privacy controls |
| 09 — Research Publication Management | Implemented (pending live PostgreSQL & browser E2E verification) | Draft-compatible migration + `submission_revision` + per-revision unique review index, Express `/api/v1/publications/*` (staff & admin), DOI/non-DOI duplicate protection, ordered internal/external authorship, row-locked atomic verify/reject, and all 5 `/dashboard/publications*` + `/admin/publications*` routes |
| 10 — Public Homepage | Implemented (pending live PostgreSQL & browser E2E verification) | Public `/api/v1/public/home` & privacy-gated `/api/v1/public/staff/:id/photo`, server-rendered `/` homepage (hero search, live institutional statistics, research areas, featured researchers, recent verified publications, faculties, about, CTA), reusable `ResearcherCard`/`PublicationCard`, refined navigation/footer, and SEO/robots boundaries |
| 11 — Academic Staff Directory | Next (after live DB & browser E2E verification) | Public `/staff` searchable/filterable directory and `/staff/[id]` full public researcher profile |

Later work covers authentication and role checks, the staff directory, publications and review, research intelligence, verified-publication analytics and end-to-end tests.

MVP is a single university. Defer automatic imports, citations, messaging, multi-tenancy and mobile apps.
