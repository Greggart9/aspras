# Architecture

Next.js (`apps/web`) handles public pages, authentication UI, and staff/administrator portals, and transparently forwards same-origin browser `/api/v1/*` calls to Express (`API_INTERNAL_URL`). Express (`apps/api`) owns authentication, authorization, session management, CSRF protection, validation, business logic, Prisma database access, and orchestration with FastAPI (`apps/intelligence`). PostgreSQL 16 with `pgvector` is the single application source of truth. Only Express may access PostgreSQL and the internal FastAPI service; keep FastAPI and PostgreSQL private when deployed.

## Product positioning (Three Pillars)

ASPRAS implements the **Intelligent-based University Academic Staff Profiling and Research Analytics System** around three pillars:

1. **Academic Staff Profiling (Primary Foundation)**: Official institutional identity, faculties and departments, academic ranks, qualifications, biographies, areas of specialization, teaching interests, courses taught, academic and professional experience, achievements, and privacy-respecting public staff discovery.
2. **Research and Research Analytics (Enriching Pillar)**: Administratively verified research publications, ordered internal/external authorship, research interests, and institutional/individual research output metrics.
3. **Intelligence (Planned, Phases 13–16)**: Natural-language academic staff discovery, semantic expertise search, publication classification, keyword extraction, and research collaborator recommendations via `apps/intelligence`.

See [product-definition.md](product-definition.md) and [product-alignment-audit.md](product-alignment-audit.md).

## Phase 03–10 & Product Alignment foundations

- **Frontend layouts & public portal**: All 26 approved MVP routes use Phase 03 route group layouts (`(public)`, `(auth)`, `(staff)/dashboard`, and `(admin)/admin`), aligned navigation (`Academic Staff`, `Research Publications`, `My Profile`, `My Publications`, `Faculties & Departments`), the staff-first server-rendered public homepage (`/`), reusable `AcademicStaffCard` / `PublicationCard`, cascading Faculty/Department search, and SEO/robots boundaries. See [application-layouts.md](application-layouts.md) and [public-homepage.md](public-homepage.md).
- **Database schema**: 15 domain entities (`Faculty`, `Department`, `AcademicStaff`, `Qualification`, `CourseTaught`, `StaffExperience`, `StaffAchievement`, `Publication`, `PublicationAuthor`, `ResearchArea`, `PublicationResearchArea`, `StaffResearchInterest`, `ResearchEmbedding`, `PublicationReview`, plus `User`) and 2 authentication entities (`Session`, `AccountToken`) with provisional `pgvector` (`vector(384)`), managed through 9 committed Prisma migrations (`20260101000000_init` through `20261001000000_phase00_10_profile_alignment`). See [database-schema.md](database-schema.md).
- **Backend API & core business modules**: Express 5 with Argon2id password hashing, database-backed opaque `HttpOnly` sessions, CSRF double-submit + origin validation, endpoint rate limiting, transactional email, organizational management (`/faculties*`, `/departments*`), administrator staff provisioning (`/staff*`), comprehensive self-managed academic profiles & local media storage (`/staff/me*`, `/staff/me/specializations`, `/staff/me/courses*`, `/staff/me/experience*`, `/staff/me/achievements*`, `/research/areas`), publication submission/verification workflows (`/publications/*`), and staff-first public homepage discovery (`/public/home`, `/public/staff/:id/photo`). See [api-reference.md](api-reference.md), [authentication.md](authentication.md), [academic-profile.md](academic-profile.md), [publication-management.md](publication-management.md), and [public-homepage.md](public-homepage.md).
