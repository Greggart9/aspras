# ASPRAS Public Academic Staff Directory and Profiles

This document describes the Phase 11 implementation of the public academic staff directory (`/staff`) and comprehensive individual public academic staff profile (`/staff/[id]`) across Express (`apps/api`), PostgreSQL/Prisma, and Next.js (`apps/web`).

---

## 1. Objective & Visitor Journeys

Phase 11 delivers the primary public experience of ASPRAS (**Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**):

1. **Known-person discovery**: Locate a specific academic staff member by full name, partial name, first/last name, or title-prefixed name (e.g., `"Dr. David Adewale"`).
2. **Conventional expertise discovery**: Find academic staff by faculty, department, official academic rank, declared area of specialization, declared research interest, qualifications, teaching interests, courses taught, or verified publication titles/keywords.

Both journeys work without authentication and **do not require verified publications**—active public academic staff with zero publications remain fully discoverable.

---

## 2. Public Eligibility Rules

Reuses `PUBLIC_ACADEMIC_STAFF_WHERE` and `isStaffPubliclyDiscoverable()` in [public-eligibility.ts](../apps/api/src/modules/public/public-eligibility.ts):

- `AcademicStaff.isProfilePublic === true`
- `User.role === Role.STAFF`
- `User.status === UserStatus.ACTIVE`

Applies uniformly to `/api/v1/public/home`, `/api/v1/public/staff`, `/api/v1/public/staff/filters`, `/api/v1/public/staff/:id`, `/api/v1/public/staff/:id/publications`, and `/api/v1/public/staff/:id/photo`. Unknown, private, inactive, invited, or administrator identifiers return a generic HTTP `404 STAFF_NOT_FOUND` (and Next.js `notFound()`) without revealing record existence.

---

## 3. Conventional Search Methodology (Phase 15/18 Evaluation Baseline)

Implemented in [public-staff-search.ts](../apps/api/src/modules/public/public-staff-search.ts) and executed via parameterized PostgreSQL queries in [public.repository.ts](../apps/api/src/modules/public/public.repository.ts):

### Searchable Authorized Public Fields
- **Identity**: `firstName`, `middleName`, `lastName`, combined full name, `academicTitle`, `academicRank`.
- **Institutional**: active `Department.name`, active `Faculty.name`.
- **Professional**: `biography`, `specializations` (`TEXT[]`), `teachingInterests` (`TEXT[]`), `coursesTaught` (`title`, `code`), `qualifications` (`degree`, `fieldOfStudy`, `institution`), `experiences` (`role`, `institution`).
- **Research**: confirmed active manual `StaffResearchInterest` → `ResearchArea.name`, and **VERIFIED-only** authored `Publication.title` and `Publication.keywords`.

### Excluded Hidden Fields (Never Searched)
`User.email`, `AcademicStaff.officeLocation`, `AcademicStaff.staffCode`, `DRAFT`/`PENDING`/`REJECTED` publications, `PublicationReview` notes/reasons, private profiles, and inactive/invited accounts are strictly excluded from search queries, counts, and ranking.

### Normalization & Matching
- Trim surrounding whitespace, collapse repeated whitespace, enforce max `150` characters, reject disallowed control characters, escape SQL `ILIKE` wildcards (`%`, `_`, `\`), and preserve Unicode characters, apostrophes, and hyphens.
- Strip optional leading academic titles (`Prof.`, `Dr.`, `Mr.`, `Mrs.`, `Ms.`, `Engr.`) when matching names.
- Tokenize into up to **8** unique lowercase tokens combined with **AND** semantics across authorized public fields.

### Deterministic Relevance Ranking (Provisional Baseline)
When `sort=relevance` (default whenever `q` is non-empty), matching distinct staff records are scored deterministically with secondary tie-breaker `lastName ASC, firstName ASC, id ASC`:

1. Exact normalized full-name match (with or without title): `1000`
2. Strong first + last name multi-token match: `700`
3. Partial name match: `450` (`520` for exact first or last token)
4. Declared specialization match: `300` (`380` exact)
5. Department or faculty match: `220`
6. Teaching interest, course taught, or qualification match: `160`
7. Biography or experience match: `110`
8. Declared research interest match: `90`
9. Verified publication title or keyword match: `60` (bounded; never scales with publication volume)

Never ranks by publication count, academic rank, or profile completeness.

### Known Conventional Search Limitations
- Exact/substring token matching only; does not understand synonyms, paraphrases, or cross-concept semantic similarity (now addressed by **Phase 15 Intelligent Search** via `mode=intelligent` — see [intelligent-academic-staff-search.md](intelligent-academic-staff-search.md)) and does not provide fuzzy typo correction.
- Structured qualification category filtering is not forced onto free-text `Qualification.degree` values; qualifications remain fully searchable via conventional text search (`degree`, `fieldOfStudy`, `institution`) and semantic `ACADEMIC_PROFILE` search.
- Phase 15 extends `GET /api/v1/public/staff` with `mode=standard|intelligent` (preserving `mode=standard` as the exact conventional baseline), `q` up to `300` characters, optional `publicationResearchAreaId`, `search` metadata (including graceful fallback status), and optional `matchEvidence` items on returned cards.

---

## 4. Filtering, Sorting, Pagination & URL State

### Filters (AND semantics across categories)
- `facultyId`: Active faculty UUID (`AcademicStaff -> Department -> Faculty`).
- `departmentId`: Active department UUID; validated against `facultyId` on both frontend and backend (incompatible pairs safely return `0` results).
- `rank`: Centralized `ACADEMIC_RANKS` allowlist from [staff.constants.ts](../apps/api/src/modules/staff/staff.constants.ts).
- `specialization`: Case-insensitive exact match against declared `AcademicStaff.specializations` (`TEXT[]`).
- `researchArea`: Active `ResearchArea` UUID matching confirmed manual `StaffResearchInterest`.

Filter option counts from `GET /api/v1/public/staff/filters` represent overall eligible public directory totals (`countScope: "overall_public_directory"`).

### Sorting & Pagination
- Allowed `sort` values: `relevance` (when `q` is set), `name_asc` (default without `q`), `name_desc`.
- Server-side pagination: `page` (default `1`), `limit` (default `12`, max `50`), returning `{ page, limit, total, totalPages, hasNextPage, hasPreviousPage, sort }` plus `totalPublicStaff`.
- All parameters (`q`, `facultyId`, `departmentId`, `rank`, `specialization`, `researchArea`, `sort`, `page`) synchronize cleanly with the URL via `buildPublicStaffFilterHref()` in [navigation.ts](../apps/web/src/config/navigation.ts) for shareability, refresh, and browser back/forward support.

---

## 5. Comprehensive Individual Public Profile (`/staff/[id]`)

Implemented in [page.tsx](../apps/web/src/app/(public)/staff/[id]/page.tsx) and [public-staff-profile.tsx](../apps/web/src/features/staff/components/public/public-staff-profile.tsx):

- **Identity Header**: Photograph (`GET /api/v1/public/staff/:id/photo`) or initials fallback, official display name, official rank, clickable Department and Faculty links into `/staff`, specialization badges, authorized contact links (`mailto:` email and campus office location ONLY when explicitly enabled), and safe external links (`ORCID`, `Google Scholar`, `Academic website`).
- **Accessible Tabs** (no extra MVP routes):
  1. **Overview**: Plain-text biography (safe text rendering, paragraph breaks preserved), declared areas of specialization, quick academic summary, and declared research interests.
  2. **Qualifications**: Chronological list (`year DESC`) with transparent self-reported disclosure.
  3. **Teaching**: Declared teaching interests and informational courses taught (no enrollment/LMS features).
  4. **Experience & Achievements**: Chronological academic/professional timeline and optional awards/certifications/memberships.
  5. **Research & Activity**: Declared research interests (distinct from specializations), basic descriptive `ProfileResearchSummary` (`verifiedPublicationCount`, `publicCoAuthorCount`, `declaredResearchInterestCount`, plus `BarChart` by original publication year and `DonutChart` by publication type rendered ONLY when `verifiedPublicationCount > 0`), and paginated verified `PublicationCard` list (`GET /api/v1/public/staff/:id/publications`, 6 per page, `year DESC, verifiedAt DESC, id ASC`).

Private management metadata (`staffCode`, `userId`, `profileCompleteness`, `accountStatus`, `lastLoginAt`, `reviews`) is strictly excluded.

---

## 6. Public API Inventory

All routes are unauthenticated, emit identical privacy-safe DTOs for anonymous and authenticated callers, and set `Cache-Control: no-store` (or `no-cache, max-age=0` for photographs):

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/public/home` | Staff-first public homepage summary |
| `GET` | `/api/v1/public/staff` | Conventional search, filter, sort, and paginated public staff directory |
| `GET` | `/api/v1/public/staff/filters` | Active organizational, rank, specialization, and research-area filter options with eligible public counts |
| `GET` | `/api/v1/public/staff/:id` | Comprehensive public academic profile, basic research summary, and initial 6 verified publications |
| `GET` | `/api/v1/public/staff/:id/publications` | Paginated verified authored/co-authored publications for an eligible public profile |
| `GET` | `/api/v1/public/staff/:id/photo` | Visibility-enforced public WebP photograph stream |

---

## 7. Rendering, Metadata, Caching & Future Phase Integration

- **Rendering & Caching**: Both `/staff` and `/staff/[id]` use `export const dynamic = "force-dynamic"` and `cache: "no-store"` server fetches against `API_INTERNAL_URL` so visibility revocations take effect immediately.
- **Metadata**: `/staff` keeps base directory indexable (`Academic Staff Directory | ASPRAS`) and emits `robots: { index: false, follow: true }` on filtered/paginated URL variants; `/staff/[id]` emits `<Name> — <Rank> | ASPRAS` and minimal `Person` JSON-LD strictly for eligible public profiles and generic `noindex` metadata on `404`.
- **Phase 12**: Implemented ([public-research-publication-directory.md](public-research-publication-directory.md)). `PublicationCard` links directly to `/publications/[id]`, and `/staff/[id]` includes a `View all publications by <DisplayName>` link to `/publications?authorId=<id>` whenever `verifiedPublicationCount > 0`.
- **Phase 13, Phase 15 & Phase 18**: Phase 13 ([intelligent-research-engine.md](intelligent-research-engine.md)) now provides genuine 384-d `ACADEMIC_PROFILE` and `STAFF_RESEARCH_EXPERTISE` `pgvector` embeddings alongside the auditable conventional baseline in [public-staff-search.ts](../apps/api/src/modules/public/public-staff-search.ts) so Phase 15 semantic search can be layered cleanly and Phase 18 retrieval evaluation (`Precision@K`, `Recall@K`) can be conducted fairly.
- **Phase 17**: [public-staff-statistics.ts](../apps/api/src/modules/public/public-staff-statistics.ts) provides lightweight descriptive profile summaries without pre-building Phase 17 analytics dashboards.
