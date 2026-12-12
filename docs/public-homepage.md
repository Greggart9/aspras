# ASPRAS public homepage

This document describes the Phase 10 public homepage experience, public data architecture, privacy boundaries, SEO metadata, and future directory integration contracts across Express (`apps/api`) and Next.js (`apps/web`).

---

## 1. Homepage product objective

The public homepage (`/`) provides unauthenticated visitors with a credible single-university academic staff discovery and research analytics portal. It prioritizes **Academic Staff Profiling** first—helping visitors locate university academic staff by name, faculty, department, qualification, or specialization—while positioning verified research publications as an enriching scholarly contribution section and clearly marking planned intelligence features. It deliberately avoids subscription/SaaS marketing patterns, fabricated metrics, and public registration.

---

## 2. Homepage information architecture

Rendered in semantic HTML sections with a single primary `<h1>` (`Find academic staff. Discover their expertise.`) and logical `<h2>` headings:

1. Public navigation header (`PublicNavbar`: `Home`, `Academic Staff`, `Research Publications`, `About`)
2. Hero and staff-first discovery search (`HeroSection` + `AcademicStaffSearch` with live cascading Faculty → Department selectors and declared expertise shortcuts)
3. Institutional overview statistics (`InstitutionalStatistics`: Public academic staff profiles, Active faculties, Academic departments, Verified research publications)
4. Explore academic staff (`#academic-staff` using `AcademicStaffCard`, showing photo, name, rank, department/faculty, top qualifications, declared specializations, and secondary verified publication count — never excluding staff with zero publications)
5. Browse by faculty and department (`#faculties` with active department shortcut links)
6. Explore academic expertise (`#expertise` clearly distinguishing declared **Areas of specialization** from institutional **Research interests**)
7. Research contributions and scholarly activity (`#research-contributions` featuring recent verified `PublicationCard` items as supporting scholarly output)
8. About ASPRAS (`#about` highlighting the three pillars: Academic staff profiling, Research and research analytics, and Intelligent discovery [Planned])
9. University academic expertise CTA (`ResearchDiscoveryCta`)
10. Shared public footer (`PublicFooter`)

---

## 3. Shared public layout

Preserves [apps/web/src/app/(public)/layout.tsx](../apps/web/src/app/(public)/layout.tsx) → [PublicLayout](../apps/web/src/components/layout/public-layout.tsx), providing `SkipNavigation`, `PublicNavbar`, `<main id="main-content">`, and `PublicFooter` without duplicating navigation inside individual pages or mounting dashboard sidebars. Reused by `/staff`, `/staff/[id]`, `/publications`, and `/publications/[id]`.

---

## 4. Public navigation

Centralized in [apps/web/src/config/public-navigation.ts](../apps/web/src/config/public-navigation.ts):

- Desktop & mobile links: `Home` (`/`), `Academic Staff` (`/staff`), `Research Publications` (`/publications`), `About` (`/#about`).
- Authentication-aware account action ([PublicAuthAction](../apps/web/src/components/layout/public-auth-action.tsx)): renders `Sign in` (`/login`) for anonymous visitors (or if auth status is temporarily unavailable), `Go to dashboard` (`/dashboard`) for `STAFF`, and `Go to dashboard` (`/admin`) for `ADMIN`.

---

## 5. Hero search behavior

[AcademicStaffSearch](../apps/web/src/features/home/components/academic-staff-search.tsx) provides a keyboard-accessible staff-first discovery bar with a **Standard search / Intelligent search** mode toggle, text search (`q` up to `300` characters), live cascading **Faculty** and **Department** selectors sourced from active PostgreSQL records, quick declared specialization chips, and a subtle link to `/publications`. Submitting the search bar navigates directly into `/staff` (passing `mode=intelligent` when selected, omitting `mode` when `standard`), while publication links navigate to `/publications` and `/publications/[id]`. See [intelligent-academic-staff-search.md](intelligent-academic-staff-search.md).

---

## 6. Search parameter conventions

Shared via `buildPublicSearchHref()` and `buildPublicStaffFilterHref()` in [apps/web/src/config/navigation.ts](../apps/web/src/config/navigation.ts):

- `q` — Text search query (`/staff?q=...`, `/publications?q=...`)
- `facultyId` — `Faculty.id` filter (`/staff?facultyId=...`)
- `departmentId` — `Department.id` filter (`/staff?facultyId=...&departmentId=...`)
- `specialization` — Declared specialization filter (`/staff?specialization=...`)
- `researchArea` — `ResearchArea.id` filter (`/staff?researchArea=...`)
- `type` / `year` / `fromYear` / `toYear` / `authorId` — Publication filters implemented in Phase 12 (`/publications`)

---

## 7. Public API architecture

Implemented in `apps/api/src/modules/public/` and mounted at `/api/v1/public` without authentication middleware:

- `GET /api/v1/public/home` — Aggregated public homepage payload (`Cache-Control: no-store`).
- `GET /api/v1/public/staff/:id/photo` — Controlled public photograph delivery (`Cache-Control: no-cache, max-age=0`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`).

Both endpoints enforce the exact same public boundary regardless of whether the caller is anonymous or holds an authenticated `STAFF` / `ADMIN` session.

---

## 8. Public homepage response contract

```json
{
  "success": true,
  "data": {
    "statistics": {
      "publicAcademicStaff": 0,
      "activeFaculties": 0,
      "activeDepartments": 0,
      "verifiedPublications": 0
    },
    "academicStaff": [],
    "faculties": [],
    "expertiseAreas": [],
    "researchAreas": [],
    "recentPublications": []
  }
}
```

Collection caps enforced server-side: `academicStaff` ≤ 6, `faculties` ≤ 6 (each including active child `departments`), `expertiseAreas` ≤ 8 (aggregated from publicly eligible staff `specializations`), `researchAreas` ≤ 8, `recentPublications` ≤ 6.

---

## 9. Academic staff public eligibility

Defined once in `PUBLIC_ACADEMIC_STAFF_WHERE` ([public-eligibility.ts](../apps/api/src/modules/public/public-eligibility.ts)), matching `computePublicEligibility()`:

- `AcademicStaff.isProfilePublic === true`
- `User.role === Role.STAFF`
- `User.status === UserStatus.ACTIVE`

Academic staff with zero verified publications remain fully eligible. Excludes `INVITED`, `INACTIVE`, private (`isProfilePublic = false`), and `ADMIN` accounts.

---

## 10. Contact and office location privacy

Homepage staff cards and `GET /api/v1/public/home` **never** include `email`, `staffCode`, `officeLocation`, `userId`, `passwordHash`, `biography`, session data, or invitation metadata (strict data minimization). Institutional email and campus office location exposure on full public profiles in Phase 11 are governed independently by `publicEmail` and `publicOfficeLocation` (each effective only when `isProfilePublic && ACTIVE`).

---

## 11. Publication verification eligibility

Reuses `VERIFIED_PUBLICATION_WHERE` (`status: PublicationStatus.VERIFIED`) from Phase 09 directly in Prisma queries. `DRAFT`, `PENDING`, and `REJECTED` records, as well as review history, rejection reasons, and administrator notes, are never exposed publicly.

---

## 12. Public authorship privacy

Verified publications preserve ordered bibliographic author credit (`PublicationAuthor`) even if an internal author's profile is private or inactive. However, `publicProfileId` is set **only** when the internal author is currently publicly discoverable (`isStaffPubliclyDiscoverable`); private/inactive internal authors and external authors render as plain text without profile links.

---

## 13. Institutional statistics definitions

Derived from live parallel Prisma `count` queries using identical eligibility rules:

- `discoverableResearchers`: `academicStaff.count({ where: PUBLIC_RESEARCHER_WHERE })`
- `verifiedPublications`: `publication.count({ where: VERIFIED_PUBLICATION_WHERE })` (unique `Publication.id`, never `PublicationAuthor` rows)
- `activeFaculties`: `faculty.count({ where: { isActive: true } })`
- `activeDepartments`: `department.count({ where: { isActive: true, faculty: { isActive: true } } })`

---

## 14. Research area ordering

Active `ResearchArea` rows are ordered deterministically by the count of publicly discoverable staff declaring confirmed `MANUAL` interest (`DESC`), then `name ASC`, `id ASC`, capped at 8. Zero-count active taxonomy areas remain visible with an accurate count of `0` when fewer than 8 areas have public researchers.

---

## 15. Featured researcher selection

Uses a neutral deterministic ordering (`lastName ASC, firstName ASC, id ASC`, capped at 6)—never ranking researchers by publication count, completeness score, or academic rank, and never labeling staff as "top" or "best".

---

## 16. Recent publication ordering

Verified publications are ordered by `verifiedAt DESC, createdAt DESC, id ASC`, capped at 6, and explicitly described as recently verified scholarly contributions alongside their actual publication year.

---

## 17. Faculty data eligibility

Only active faculties (`isActive: true`) are returned (`name ASC, id ASC`, capped at 6). Each card reports counts of active child departments (`departments.isActive = true`) and publicly discoverable researchers (`PUBLIC_RESEARCHER_WHERE`).

---

## 18. Public photograph access

Reuses Phase 08 `ProfilePhotoStorage` behind `GET /api/v1/public/staff/:id/photo`:

- Validates `:id` as UUID (`400` otherwise; blocks traversal).
- Verifies `PUBLIC_RESEARCHER_WHERE` on every request (`404` for private, inactive, invited, or missing profiles).
- Streams `image/webp` with `Cache-Control: no-cache, max-age=0` so toggling profile visibility to private immediately revokes public image access. Never exposes local disk paths or raw storage keys.

---

## 19. Frontend component organization

- **Reusable public components** (`apps/web/src/components/public/`): `public-section.tsx`, `researcher-card.tsx` (reused in Phase 11), `publication-card.tsx` (reused in Phase 12).
- **Homepage feature** (`apps/web/src/features/home/`): `types.ts` and `components/{hero-section,research-discovery-search,institutional-statistics,research-areas-section,featured-researchers-section,recent-publications-section,faculties-section,about-section,research-discovery-cta,home-dynamic-sections}.tsx`.
- **Service**: [apps/web/src/services/public.service.ts](../apps/web/src/services/public.service.ts).
- **Route**: [apps/web/src/app/(public)/page.tsx](../apps/web/src/app/(public)/page.tsx).

---

## 20. Server rendering strategy

`apps/web/src/app/(public)/page.tsx` uses `export const dynamic = "force-dynamic"` and calls `fetchServerPublicHomepage()` against `API_INTERNAL_URL` with `cache: "no-store"`. This delivers full server-rendered HTML on every request without requiring PostgreSQL at `next build` time, while keeping only interactive search/retry/auth controls as small Client Components.

---

## 21. Caching and privacy behavior

Both Express (`Cache-Control: no-store` on `/api/v1/public/home`; `Cache-Control: no-cache, max-age=0` on `/api/v1/public/staff/:id/photo`) and Next.js (`force-dynamic` + `cache: "no-store"`) avoid shared caching for profile-bearing public responses so privacy revocations, account deactivations, and new verifications take effect immediately.

---

## 22. SEO metadata

- `generateMetadata()` in [apps/web/src/app/(public)/page.tsx](../apps/web/src/app/(public)/page.tsx) sets title, description, OpenGraph metadata, and conditional canonical URL via `getConfiguredPublicBaseUrl()` (omitting `localhost`/loopback).
- Minimal truthful `WebSite` JSON-LD is rendered without fabricated institutional addresses or claims.
- [apps/web/src/app/robots.ts](../apps/web/src/app/robots.ts) disallows `/dashboard`, `/admin`, `/login`, `/forgot-password`, `/reset-password`, `/activate-account`, and `/api/`, reinforced by `robots: { index: false, follow: false }` in private layouts.

---

## 23. Responsive requirements

Responsive grids scale cleanly across 375px–1440px: 2-column→4-column statistics, 1→2→4-column research areas, 1→2→3-column featured researchers and faculties, 1→2-column publications, stacked→row search bar, and Sheet-based mobile navigation.

---

## 24. Accessibility requirements

Semantic `<header>`, `<nav>`, `<main>`, `<section aria-labelledby>`, `<footer>` landmarks; single `<h1>`; `SkipNavigation`; labeled `<form role="search">` with `aria-pressed` mode toggles; accessible `UserAvatar` alt/initials fallback; visible keyboard focus; and reduced-motion-safe styling without color-only state indicators.

---

## 25. Testing instructions

```bash
pnpm --filter @aspras/api test      # Runs public-homepage.test.ts (unit, privacy, photo security, HTTP journeys)
TEST_DATABASE_URL="postgresql://aspras:aspras_local@127.0.0.1:5432/aspras_test" pnpm --filter @aspras/api test:db
pnpm --filter @aspras/web test      # Runs navigation & search URL encoding tests
pnpm typecheck && pnpm lint && pnpm build
```

---

## 26. Known limitations

- Public homepage search currently uses conventional text/filter retrieval via `/staff` (Phase 11) and `/publications` (Phase 12); semantic expertise search arrives in Phase 15.
- Public homepage aggregates execute in parallel without a single serializable snapshot (eventual read consistency across concurrent admin updates).

---

## 27. Phase 11 directory integration

Implemented in Phase 11 ([public-academic-staff-directory.md](public-academic-staff-directory.md)): `/staff` and `/staff/[id]` reuse `PUBLIC_ACADEMIC_STAFF_WHERE`, `AcademicStaffCard`, `formatPublicStaffPhotoUrl`, `GET /api/v1/public/staff/:id/photo`, and consume `?q=`, `?researchArea=`, `?specialization=`, `?facultyId=`, and `?departmentId=` query parameters while independently re-validating eligibility on `/staff/[id]`.

---

## 28. Phase 12 publication directory integration

Implemented in Phase 12 ([public-research-publication-directory.md](public-research-publication-directory.md)): `/publications` and `/publications/[id]` reuse `VERIFIED_PUBLICATION_WHERE`, `PublicationCard`, public authorship privacy projection (`publicProfileId` gated by `isStaffPubliclyDiscoverable`), and consume `?q=`, `?type=`, `?year=`, `?fromYear=`, `?toYear=`, `?facultyId=`, `?departmentId=`, `?authorId=`, and `?researchArea=`.

---

## 29. Future semantic search integration

Phase 15 will upgrade discovery search with semantic expertise search over verified publications and publicly eligible researcher profiles while preserving the same privacy boundaries and search parameter conventions.
