# ASPRAS Individual & Institutional Research Analytics (Phase 17)

**Status:** Implemented & verified against local PostgreSQL 16 (`pgvector`), Express 5, Next.js 15 production build, and live Python FastAPI (`all-MiniLM-L6-v2`)  
**Metric Specification:** [analytics-metric-dictionary.md](analytics-metric-dictionary.md)

---

## 1. Objectives & Product Alignment

ASPRAS implements **Development of an Intelligent-based University Academic Staff Profiling and Research Analytics System** around three ordered pillars:

1. **Academic Staff Profiling (Primary Foundation)**: `AcademicStaff` remains the central entity across `/dashboard`, `/admin`, and `/admin/analytics`. Staff dashboards lead with academic identity, faculty/department affiliation, authoritative 8-section profile completeness, academic qualifications, specializations, courses taught, experiences, and declared research interests. Zero-publication academic staff remain fully represented across all staff analytics and receive truthful, non-punitive research empty states (`classificationCoverage.isApplicable = false`, `coverageRatio = null`).
2. **Research Analytics (Supporting Descriptive Capability)**: Verified research contributions enrich academic staff profiles and institutional oversight without introducing performance rankings, promotion scoring, H-index calculations, or fabricated citation/forecast figures.
3. **Intelligence (Enabling Capability)**: Confirmed semantic classifications (`PublicationResearchArea.isConfirmed = true`), stored compatible `pgvector` representation readiness (`ACADEMIC_PROFILE`, `STAFF_RESEARCH_EXPERTISE`, `PUBLICATION`, `RESEARCH_AREA`), and Phase 16 collaborator recommendation previews integrate transparently without conflating recommendations with recorded co-authorship or classification coverage with model accuracy.

---

## 2. Core Data Integrity & Aggregation Rules

- **Academic staff vs. administrator accounts**: All institutional staff statistics filter `User.role = 'STAFF'`. `Role.ADMIN` accounts without academic appointments never appear in academic staff headcounts.
- **Official publication eligibility**: Only `Publication.status = 'VERIFIED'` contributes to research output trends, type distributions, research area distributions, organizational participation, and recorded co-authorship. `DRAFT`, `PENDING`, and `REJECTED` records appear strictly in submission workflow queues.
- **Authorship vs. submission ownership**: Individual verified research attribution follows internal `PublicationAuthor.staffId` links (`Publication.submittedById` is used solely for "My publication submissions" workflow tracking). External authors (`staffId = null`) never inflate internal staff counts or co-author pairs.
- **Unique publication deduplication**: Institutional and organizational totals deduplicate strictly by `Publication.id` (`COUNT(DISTINCT p.id)`).
- **Current affiliation attribution**: Because historical department/faculty snapshots are not stored at publication time, faculty participation, department participation, and cross-unit collaboration attribute verified works using current recorded affiliations (`AcademicStaff.departmentId -> Department.facultyId`). Every relevant endpoint (`metadata.attribution = "CURRENT_STAFF_AFFILIATION"`), UI view, and CSV export discloses this rule explicitly.
- **Overlapping vs. mutually exclusive dimensions**:
  - *Mutually exclusive*: account status, academic rank, current staff faculty/department headcount, profile completeness buckets (`80-100%`, `50-79%`, `Below 50%`), highest recorded qualification tier per staff member, and `PublicationType`.
  - *Overlapping (`*CountsMayOverlap = true`)*: confirmed research area distributions, faculty/department verified publication participation, and declared specializations. Overlapping counts are never summed together as unique publications.
- **Highest recorded qualification deduplication**: [qualification-hierarchy.ts](../apps/api/src/modules/analytics/qualification-hierarchy.ts) maps free-text `Qualification.degree` values conservatively into `Doctorate` > `Master's` > `Postgraduate Diploma / Fellowship` > `Bachelor's` > `Other / Unclassified` (and `No qualification recorded`) while preserving original degree rows and counting each staff member at most once.
- **Canonical undirected co-authorship & cross-unit participation**: [analytics-aggregations.ts](../apps/api/src/modules/analytics/analytics-aggregations.ts) deduplicates `(publicationId, staffId)` per verified publication, orders internal author pairs canonically (`min(a,b):max(a,b)`), flags cross-department (`>= 2` distinct internal departments) and cross-faculty (`>= 2` distinct internal faculties) works without multiplying counts across department combinations, and keeps Phase 16 recommendations strictly excluded.
- **Intelligence coverage & Python outage resilience**: [analytics.repository.ts](../apps/api/src/modules/analytics/analytics.repository.ts) computes all descriptive statistics and stored intelligence coverage diagnostics directly in PostgreSQL inside short `RepeatableRead` transactions—zero Python requests are made for analytics, so all staff and admin dashboards remain `200 OK` when Python is offline.

---

## 3. Date & Filter Semantics

- **Research trends**: Grouped by `Publication.year` (`1900..currentYear+1`, max 50-year span validated in [analytics.schema.ts](../apps/api/src/modules/analytics/analytics.schema.ts)), with intermediate years zero-filled. Without year filters, totals and CSV reports cover all years while trend charts show up to 50 years. A start-only filter ends at the current year or at the 50-year limit, whichever comes first, unless the starting year is later than the current year.
- **Operational timestamps**: `submittedAt`, `verifiedAt`, `updatedAt`, and `generatedAt` serialize in ISO-8601 `UTC` (`metadata.reportingTimezone = "UTC"`).
- **Scope isolation**: `startYear` and `endYear` filter research output, confirmed research areas, and collaboration analytics; they do not alter current provisioned academic staff headcounts (`/admin/analytics/staff`).
- **Same-author combined filters**: Combining `facultyId`, `departmentId`, and `rank` on publication/collaboration analytics requires a single `EXISTS (...)` subquery over `publication_authors -> academic_staff -> departments` so one internal author satisfies every selected constraint simultaneously.
- **Organization compatibility**: Supplying an incompatible `facultyId` + `departmentId` pair is rejected with `400 VALIDATION_ERROR`.

---

## 4. Backend Architecture & API Endpoints

Module directory: `apps/api/src/modules/analytics/`

- [analytics.constants.ts](../apps/api/src/modules/analytics/analytics.constants.ts)
- [qualification-hierarchy.ts](../apps/api/src/modules/analytics/qualification-hierarchy.ts)
- [analytics-aggregations.ts](../apps/api/src/modules/analytics/analytics-aggregations.ts)
- [analytics.schema.ts](../apps/api/src/modules/analytics/analytics.schema.ts)
- [analytics.types.ts](../apps/api/src/modules/analytics/analytics.types.ts)
- [analytics.repository.ts](../apps/api/src/modules/analytics/analytics.repository.ts)
- [analytics.service.ts](../apps/api/src/modules/analytics/analytics.service.ts)
- [analytics-export.service.ts](../apps/api/src/modules/analytics/analytics-export.service.ts)
- [analytics.controller.ts](../apps/api/src/modules/analytics/analytics.controller.ts)
- [analytics.routes.ts](../apps/api/src/modules/analytics/analytics.routes.ts)

### Staff Endpoints (`Role.STAFF` only, `Cache-Control: private, no-store`)

Subject resolved exclusively from `req.auth.user.id`; arbitrary `staffId` / `academicStaffId` query parameters are rejected (`400 VALIDATION_ERROR`).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/staff/me/dashboard` | Personalized academic identity, authoritative 8-section completeness (`calculateProfileCompleteness`), specializations/interests summary, verified authored vs. owned submission counts, recent submissions (max 6), 5-year trend |
| `GET` | `/api/v1/staff/me/analytics` | Year-filtered (`startYear`, `endYear`) personal verified summary, trend, publication type breakdown, overlapping confirmed research areas, classification coverage, separate declared interests, and privacy-safe recorded co-authors (`publicProfileId` null when colleague is private/inactive) |
| `GET` | `/api/v1/staff/me/analytics/export` | Authorized individual CSV download (`reportType=verified_publications\|research_areas\|coauthors`) |

### Administrator Endpoints (`Role.ADMIN` only, `Cache-Control: private, no-store`)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/admin/dashboard` | Institutional academic staff population by status & visibility, active faculties/departments, completeness buckets, actionable operational workload counts, verified research summary, 5-year trend |
| `GET` | `/api/v1/admin/analytics/filters` | Filter metadata (year bounds, faculties, departments, official ranks, publication types, research areas) |
| `GET` | `/api/v1/admin/analytics/staff` | Current academic staff population by status, faculty, department, rank, highest qualification tier, overlapping specializations, completeness tiers & section gaps |
| `GET` | `/api/v1/admin/analytics/research` | Unique verified publications, internal authorship credits, scoped staff participation (`>=1` vs `0` verified pubs), annual trend, publication types, overlapping faculty & department participation |
| `GET` | `/api/v1/admin/analytics/research-areas` | Overlapping confirmed research area counts, coverage, top-5 annual area trend, faculty area breakdown |
| `GET` | `/api/v1/admin/analytics/collaboration` | Canonical co-author pairs (`<=25` displayed, truncation metadata), multi-author works, cross-department & cross-faculty counts, cross-unit pairs (`<=15`) |
| `GET` | `/api/v1/admin/analytics/intelligence` | Stored PostgreSQL coverage across `ACADEMIC_PROFILE`, `STAFF_RESEARCH_EXPERTISE`, `PUBLICATION`, `RESEARCH_AREA` embeddings (excluding stale/incompatible/private-ineligible rows), durable `IntelligenceJob` counts, and classification run review status |
| `GET` | `/api/v1/admin/analytics/export` | Authorized institutional CSV download (`reportType=academic_staff_summary\|verified_publications_summary\|research_area_distribution\|faculty_participation\|department_participation\|coauthorship_summary`) |

---

## 5. CSV Export Security & Consistency

- Uses RFC 4180 delimiter/quote/CR/LF escaping and prepends `'` to string values whose raw or trimmed text begins with spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Calls the exact same `AnalyticsService` / `RepeatableRead` snapshots as the dashboard JSON endpoints so exported row counts and metrics reconcile directly with filtered UI displays.
- Sets `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="..."`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `X-Export-Row-Count`, and `X-Export-Truncated`, capped at `5000` rows.

---

## 6. Frontend Dashboard & Analytics Architecture

Preserves all **26** approved MVP `page.tsx` routes and consumes `apps/web/src/app/globals.css` semantic and `--chart-1..8` tokens exclusively (`0` hardcoded hex colors):

- **Shared chart addition**: [horizontal-bar-chart.tsx](../apps/web/src/components/charts/horizontal-bar-chart.tsx) extending Recharts + `ChartContainer` + accessible `<details>` `ChartDataTable`.
- **State, service & query isolation**: [types.ts](../apps/web/src/features/analytics/types.ts), [utils.ts](../apps/web/src/features/analytics/utils.ts), [query-keys.ts](../apps/web/src/features/analytics/query-keys.ts) (keys scoped by authenticated `userId`), [analytics.service.ts](../apps/web/src/services/analytics.service.ts), [use-analytics.ts](../apps/web/src/features/analytics/hooks/use-analytics.ts).
- **`/dashboard`** ([staff-dashboard.tsx](../apps/web/src/features/dashboard/components/staff-dashboard.tsx), [profile-completeness-card.tsx](../apps/web/src/features/dashboard/components/profile-completeness-card.tsx), [recent-publication-activity.tsx](../apps/web/src/features/dashboard/components/recent-publication-activity.tsx), Phase 16 [dashboard-collaborator-preview.tsx](../apps/web/src/features/collaborators/components/dashboard-collaborator-preview.tsx)).
- **`/dashboard/analytics`** ([staff-analytics.tsx](../apps/web/src/features/analytics/components/staff-analytics.tsx)).
- **`/admin`** ([admin-dashboard.tsx](../apps/web/src/features/dashboard/components/admin-dashboard.tsx), [administrative-action-items.tsx](../apps/web/src/features/dashboard/components/administrative-action-items.tsx)).
- **`/admin/analytics`** ([institutional-analytics.tsx](../apps/web/src/features/analytics/components/institutional-analytics.tsx), [analytics-filter-bar.tsx](../apps/web/src/features/analytics/components/analytics-filter-bar.tsx), [analytics-export-menu.tsx](../apps/web/src/features/analytics/components/analytics-export-menu.tsx), and five lazy/tabbed section components).

---

## 7. Performance Observations & Database Methodology

Measured locally against `aspras_test` (`darwin arm64 Apple M1 Pro`, `15` academic staff, `19` verified publications, `57` publication authors, `18` research areas, `5` stored embeddings), 5 repetitions per endpoint:

| Endpoint | Median (ms) | p95 (ms) |
| --- | --- | --- |
| `GET /staff/me/dashboard` | `5.63` | `7.46` |
| `GET /staff/me/analytics` | `4.30` | `5.68` |
| `GET /admin/dashboard` | `4.91` | `7.37` |
| `GET /admin/analytics/staff` | `5.73` | `7.63` |
| `GET /admin/analytics/research` | `4.34` | `8.58` |
| `GET /admin/analytics/research-areas` | `3.20` | `5.56` |
| `GET /admin/analytics/collaboration` | `2.87` | `3.48` |
| `GET /admin/analytics/intelligence` | `5.11` | `5.33` |
| `GET /admin/analytics/export` (`verified_publications_summary`) | `4.17` | `4.41` |

Sample PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` for verified publication type grouping executed in `0.028 ms` (`Planning Time: 0.079 ms`). Existing schema indexes (`publications_status_year_idx`, `publication_authors_publication_id_idx`, `publication_authors_staff_id_idx`, `academic_staff_department_id_idx`, `pub_research_areas_pub_confirmed_idx`) covered all access paths cleanly with no schema migration required. Note: these timings measure local development throughput on a small dataset, not institutional production scale.

---

## 8. Verification Summary & Known Limitations

- **API Unit & HTTP Authorization Tests**: `79/79 passed` (`pnpm --filter @aspras/api test`, including `analytics.unit.test.ts`).
- **Live PostgreSQL Integration Tests (`aspras_test`)**: `17/17 passed` with `0` skips (`TEST_DATABASE_URL=... pnpm --filter @aspras/api test:db`), verifying Section 57 exact multi-faculty/multi-department counts, privacy boundaries, same-author combined filters, intelligence coverage denominators, and CSV reconciliation.
- **Web Unit Tests**: `12/12 passed` (`pnpm --filter @aspras/web test`).
- **Python Intelligence Tests**: `20/20 passed` (`pnpm test:intelligence`).
- **Live E2E Journeys A–J**: All 10 journeys passed against live Express + PostgreSQL 16 + live `uvicorn` (`all-MiniLM-L6-v2`), including Python outage resilience (Journey H).
- **Typecheck / Lint / Production Build**: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm db:validate`, and `pnpm db:status` all exited `0`; `26` `page.tsx` routes and `0` hardcoded hex colors outside `globals.css`.
- **Known Limitations**:
  - Organizational research participation reflects current recorded staff affiliations because historical affiliation snapshots at publication time are absent.
  - Institutional staff analytics evaluate `calculateProfileCompleteness` across scoped `AcademicStaff` rows in PostgreSQL `RepeatableRead` transactions; if university headcounts exceed several thousand staff in future deployments, server-side SQL completeness pre-aggregation or cached rollups may be warranted.
  - Interactive Chrome responsive (`375px–1440px`) and axe visual audits of the newly implemented Phase 17 dashboard screens remain unexecuted in this terminal session (`Phase 18` formal verification will execute full browser accessibility & responsive audits).
