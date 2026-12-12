# ASPRAS Public Research Publication Directory

This document describes the Phase 12 public research publication directory (`/publications`) and individual publication detail experience (`/publications/[id]`) across Express (`apps/api`), PostgreSQL/Prisma, and Next.js (`apps/web`).

---

## 1. Objective & Relationship to Academic Staff Profiling

ASPRAS is built around **Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System**:

1. **Academic Staff Profiling** (Primary foundation — Phases 00–11).
2. **Research and Research Analytics** (Enriching pillar — Phase 12 completes conventional verified publication discovery before Phase 13 intelligence).
3. **Intelligence** (Planned Phases 13–16 — semantic search, automated classification, keyword extraction, collaborator recommendations).

The public research publication directory complements `/staff` and `/staff/[id]` by making administratively verified university scholarship discoverable, searchable, filterable, and linked back to eligible public academic staff profiles without repositioning ASPRAS as a journal repository or citation-metric platform.

---

## 2. Publication Eligibility vs. Academic Staff Profile Eligibility

Phase 12 enforces two strictly separate public eligibility rules:

1. **Verified-only publication eligibility (`VERIFIED_PUBLICATION_WHERE`)**:
   - Only publications with `status = PublicationStatus.VERIFIED` are eligible for public listing, search, filter counts, detail views, related recommendations, or metadata generation.
   - `DRAFT`, `PENDING`, and `REJECTED` publications are never returned in any public endpoint and return a generic HTTP `404` on `/api/v1/public/publications/:id` and `/api/v1/public/publications/:id/related` (indistinguishable from nonexistent IDs).
2. **Bibliographic authorship vs. current profile visibility**:
   - Author attribution on a verified publication is part of the historical scholarly record: if an internal author later hides their profile (`isProfilePublic = false`) or becomes `INACTIVE`, their bibliographic author name remains on the verified publication in its original `position` order.
   - Current academic profile linkage (`publicProfileId`, `photoUrl`, current `academicRank`, `departmentName`, `facultyName`) is exposed **only** when the internal staff member currently satisfies `isStaffPubliclyDiscoverable` (`user.status === ACTIVE && isProfilePublic === true`).
   - External contributors display their stored `name` and optional `affiliation` only, without profile links.
   - Internal submitter metadata (`submittedById`, `submissionRevision`, `PublicationReview` notes/reasons, reviewer identities, staff codes, and private user emails) is never exposed publicly.

---

## 3. Conventional Publication Search Methodology

Implemented in [public-publication-search.ts](../apps/api/src/modules/public/public-publication-search.ts) and executed via safe parameterized PostgreSQL queries in [public.repository.ts](../apps/api/src/modules/public/public.repository.ts):

### 3.1 Query Normalization & DOI Support

- Normalizes Unicode (`NFKC`), trims and collapses whitespace, caps length at `160` characters, escapes SQL `LIKE` wildcards (`\`, `%`, `_`), and splits into up to `8` deduplicated tokens (AND semantics across tokens).
- Automatically extracts normalized DOI targets via `normalizeDoi` when visitors paste `https://doi.org/10.xxxx/...`, `http://dx.doi.org/10.xxxx/...`, `doi:10.xxxx/...`, or raw `10.xxxx/...` identifiers.

### 3.2 Authorized Searchable Public Fields

Only `VERIFIED` publications are searched, across explicitly authorized public columns:

1. `publications.title`
2. `publications.doi` (exact normalized match or substring match)
3. `publication_authors.name` (bibliographic names of ordered authors)
4. `publications.keywords` (via `unnest`)
5. `publications.venue`
6. Confirmed manual active `publication_research_areas` (`source = 'MANUAL'`, `is_confirmed = true`, `research_areas.is_active = true`)
7. `publications.abstract`

### 3.3 Hidden-Data Search Protection

Private and internal columns are **never** referenced in SQL `WHERE`, ranking, or `SELECT` expressions:

- `DRAFT`, `PENDING`, and `REJECTED` publication records
- `publication_reviews` (`notes`, `reason`, `reviewer_id`)
- `users.email`, `academic_staff.biography`, `academic_staff.office_location`, `academic_staff.staff_code`
- Unconfirmed or inactive research area rows

### 3.4 Deterministic Relevance Ranking

When a search query is present and `sort=relevance` (the automatic default for active queries):

| Signal | Weight |
| --- | --- |
| Exact normalized DOI match | `1200` |
| Exact title match | `1000` |
| Strong title match (phrase or prefix) | `700` |
| Title token match | `420` |
| Exact author name match | `340` |
| Author name token match | `220` |
| Exact keyword match | `250` |
| Keyword token match | `170` |
| Venue match | `180` |
| Confirmed manual research area match | `140` |
| Abstract match | `80` |

Tie-breakers: `year DESC`, `verifiedAt DESC`, `title ASC`, `id ASC`.

### 3.5 Conventional Baseline Limitations

This phase intentionally implements lexical/substring matching rather than semantic retrieval. Synonyms, conceptual similarity, and automated topic classification are deferred to Phases 13–15, where this conventional implementation serves as an auditable baseline for Phase 18 retrieval evaluation (`Precision@K`, `Recall@K`).

---

## 4. Filtering, Conservative Organizational Privacy, Sorting & Pagination

### 4.1 Supported URL & Query Parameters

Shared via `buildPublicPublicationFilterHref` in [navigation.ts](../apps/web/src/config/navigation.ts):

| Parameter | Purpose |
| --- | --- |
| `q` | Conventional text or DOI search |
| `type` | `PublicationType` (`JOURNAL_ARTICLE`, `CONFERENCE_PAPER`, `BOOK`, `BOOK_CHAPTER`, `OTHER`) |
| `year` | Exact publication year |
| `fromYear` / `toYear` | Inclusive year range (validated `fromYear <= toYear`) |
| `facultyId` | Active contributing faculty |
| `departmentId` | Active contributing department (automatically cleared if incompatible with selected faculty) |
| `authorId` | Currently publicly discoverable internal academic staff author (linked from `/staff/[id]`) |
| `researchArea` | Active `ResearchArea.id` linked via confirmed manual `PublicationResearchArea` rows |
| `sort` | `relevance` (default when `q` present), `year_desc` (default otherwise), `year_asc`, `title_asc`, `verified_desc` |
| `page` | Positive integer page number (12 results/page on UI; API supports `1..50`) |

### 4.2 Conservative Organizational Attribution Privacy

- Filtering by `facultyId` or `departmentId` matches a verified publication **only** when at least one `PublicationAuthor` row belongs to an internal `AcademicStaff` record that is **both** in that active faculty/department **and** currently publicly discoverable (`user.status = ACTIVE && isProfilePublic = true`).
- Filter counts (`GET /api/v1/public/publications/filters`) apply the same conservative rule using `COUNT(DISTINCT p.id)` so a co-authored publication never increments a faculty or department count more than once and never reveals hidden/inactive staff affiliations.
- Filtering by `authorId` first verifies that the requested staff member is currently publicly discoverable; private, inactive, or nonexistent `authorId` values cleanly return `0` results and `activeAuthor: null`.

---

## 5. Bibliographic Reference Generator

Implemented deterministically in [reference-formatter.ts](../apps/web/src/features/publications/reference-formatter.ts) and rendered in [publication-reference-card.tsx](../apps/web/src/features/publications/components/public/publication-reference-card.tsx):

- Preserves exact stored author order and Unicode names (no destructive name splitting or guessed initials).
- Includes stored publication year, title, venue, and normalized DOI URL (`https://doi.org/<doi>`) when present, falling back to `publicationUrl` only when DOI is absent.
- Gracefully omits missing optional fields without placeholders or fabricated volume/issue/page numbers.
- Honestly labeled as a **General bibliographic reference** (not falsely marketed as strict APA/MLA/Chicago citation formatting).
- Provides a one-click `Copy reference` button (`navigator.clipboard.writeText` with confirmation toast) plus a selectable fallback `<p>` block.

---

## 6. Conventional Related Publications Heuristic

Implemented in [public-related-publications.ts](../apps/api/src/modules/public/public-related-publications.ts) and exposed at `GET /api/v1/public/publications/:id/related`:

- Considers only **other** `VERIFIED` publications (`id !== source.id`).
- Deterministic overlap scoring:
  - `+3` per shared confirmed manual active `ResearchArea`
  - `+2` per shared case-normalized author keyword
  - `+1` per shared internal `PublicationAuthor.staffId`
- Requires score `>= 1`, returns at most `4` publications, ordered by `score DESC`, `year DESC`, `verifiedAt DESC`, `title ASC`, `id ASC`.
- Clearly labeled in the UI as related by shared metadata (keywords, research areas, or authors) — **not** AI or semantic recommendations.

---

## 7. Public Publication API Endpoints

All routes are unauthenticated, emit identical privacy-safe DTOs for anonymous and authenticated callers, and set `Cache-Control: no-store`:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/public/publications` | Conventional search, filter, sort, and paginated verified publication directory |
| `GET` | `/api/v1/public/publications/filters` | Publication types, years, active faculties/departments, and confirmed manual research areas with `COUNT(DISTINCT)` verified counts |
| `GET` | `/api/v1/public/publications/:id` | Complete verified publication record, ordered authors with privacy-gated profile links, keywords, and confirmed manual research areas (`404` for unverified/unknown) |
| `GET` | `/api/v1/public/publications/:id/related` | Up to 4 related verified publications selected via conventional metadata overlap (`404` for unverified/unknown) |

Static route `/publications/filters` is registered before dynamic `/publications/:id` in [public.routes.ts](../apps/api/src/modules/public/public.routes.ts).

---

## 8. Frontend Organization, Rendering, Metadata & Caching

- **Routes**:
  - [apps/web/src/app/(public)/publications/page.tsx](../apps/web/src/app/(public)/publications/page.tsx) — Server Component (`export const dynamic = "force-dynamic"`, `cache: "no-store"`), base route indexable (`Research Publications | ASPRAS`), filtered/paginated URL variants emit `robots: { index: false, follow: true }`.
  - [apps/web/src/app/(public)/publications/[id]/page.tsx](../apps/web/src/app/(public)/publications/[id]/page.tsx) — Server Component (`export const dynamic = "force-dynamic"`, `cache: "no-store"`), dynamic title/abstract metadata and minimal accurate `ScholarlyArticle` / `Book` / `Chapter` / `CreativeWork` JSON-LD strictly for verified records, and generic `notFound()` + `noindex` metadata for unknown or unverified IDs.
- **Reusable & Feature Components**:
  - [publication-card.tsx](../apps/web/src/components/public/publication-card.tsx) (shared across `/`, `/staff/[id]`, `/publications`, and related publications; caps card author list at 5 + `+N more`)
  - [public-publication-directory.tsx](../apps/web/src/features/publications/components/public/public-publication-directory.tsx) & [publication-directory-filters.tsx](../apps/web/src/features/publications/components/public/publication-directory-filters.tsx)
  - [public-publication-detail.tsx](../apps/web/src/features/publications/components/public/public-publication-detail.tsx) & [publication-reference-card.tsx](../apps/web/src/features/publications/components/public/publication-reference-card.tsx)
  - [public-staff-profile.tsx](../apps/web/src/features/staff/components/public/public-staff-profile.tsx) — includes `View all publications by <DisplayName>` linking to `/publications?authorId=<id>` whenever `verifiedPublicationCount > 0`.
- **Safe Links**: DOIs render via `https://doi.org/<normalizedDoi>` (`rel="noopener noreferrer" target="_blank"`); external URLs are verified `https://` only.

---

## 9. Testing Instructions

```bash
pnpm --filter @aspras/api test      # Runs unit & HTTP integration tests including public-publications.test.ts
TEST_DATABASE_URL="postgresql://aspras:aspras_local@127.0.0.1:5432/aspras_test" pnpm --filter @aspras/api test:db
pnpm --filter @aspras/web test      # Runs navigation, staff search, bibliographic reference & publication filter URL tests
pnpm typecheck && pnpm lint && pnpm build
```

---

## 10. Integration Boundaries for Phases 13–17

- **Phase 13–14 (Intelligence Engine & Automated Classification)**: Implemented ([intelligent-research-engine.md](intelligent-research-engine.md), [intelligent-research-classification.md](intelligent-research-classification.md)). Public filters, search, related items, and `/publications/[id]` now display effective confirmed classifications (`isConfirmed = true`, across both `MANUAL` and human-confirmed `MODEL` entries) and separate author-provided keywords from confirmed extracted keywords while keeping pending/rejected suggestions private.
- **Phase 15 (Semantic Expertise Search)**: Can layer semantic search alongside the auditable conventional search baseline in [public-publication-search.ts](../apps/api/src/modules/public/public-publication-search.ts) and [public-staff-search.ts](../apps/api/src/modules/public/public-staff-search.ts) while reusing the exact same verified-only and privacy boundaries.
- **Phase 17 (Institutional & Staff Analytics)**: Reuses the same `VERIFIED_PUBLICATION_WHERE` and distinct-publication counting semantics established in Phases 09–12.
