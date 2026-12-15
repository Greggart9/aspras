# ASPRAS API reference

This document describes the Express REST API conventions, shared error and pagination contracts, operational infrastructure and authentication endpoints, and integration boundaries.

> **Scope notice:** Infrastructure endpoints (`/api/v1/health`, `/api/v1/ready`), Phase 05 authentication endpoints (`/api/v1/auth/*`), Phase 06 organizational management endpoints (`/api/v1/faculties*`, `/api/v1/departments*`), Phase 07 administrator academic staff management endpoints (`/api/v1/staff*`), Phase 08 & Product Alignment comprehensive self-managed academic staff profile endpoints (`/api/v1/staff/me*`, `/api/v1/research/areas`), Phase 09 research publication management & review endpoints (`/api/v1/publications/me*`, `/api/v1/publications/authors/options`, `/api/v1/publications/admin*`), Phase 10 staff-first public homepage endpoint (`/api/v1/public/home`), Phase 11 & Phase 15 public academic staff directory, profile, and hybrid intelligent search endpoints (`/api/v1/public/staff*` with `mode=standard|intelligent`), Phase 12 public research publication directory & detail endpoints (`/api/v1/public/publications*`), Phase 13 internal FastAPI embedding/similarity endpoints, Phase 14 intelligent research classification & taxonomy endpoints (`/api/v1/admin/research-areas*`, `/api/v1/admin/publications/:id/intelligence*`, `/api/v1/publications/me/:id/intelligence`, plus internal FastAPI `/internal/v1/classification` and `/internal/v1/keywords/extract`), and Phase 16 personalized collaborator recommendation endpoints (`/api/v1/staff/me/collaborators`, `/api/v1/staff/me/collaborators/filters`) are operational. Individual and institutional analytics endpoints remain planned for Phase 17.

---

## 1. Base URL and versioning

- **Local development base URL**: `http://localhost:4000/api/v1` (configurable via `HOST`, `PORT`, and `NEXT_PUBLIC_API_URL`)
- **API prefix**: `/api/v1`
- **Content type**: `application/json` for request and response bodies (except `204 No Content`, which returns an empty body)

`apps/web` communicates exclusively with Express via [apps/web/src/services/api-client.ts](../apps/web/src/services/api-client.ts). The frontend never connects directly to PostgreSQL or the internal Python FastAPI service.

---

## 2. Shared response contract approach

`apps/api/src/types/api.ts` and `apps/web/src/types/api.ts` define matching TypeScript interfaces (`ApiSuccessResponse`, `ApiPaginatedResponse`, `ApiErrorResponse`, `ApiValidationErrorDetail`, `PaginationMeta`, `HealthPayload`, `ReadinessPayload`). Keeping these lightweight definitions colocated avoids introducing an unnecessary workspace package before feature DTOs emerge in Phase 05+. Prisma database models are never exposed directly as public API contracts.

---

## 3. Standard response envelopes

### Success response (`200` / `201`)

```json
{
  "success": true,
  "data": {
    "id": "example-id"
  }
}
```

### Paginated response (`200`)

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

### No content response (`204`)

Returns HTTP `204` with an empty response body (`sendNoContent(res)`).

### Error response (`4xx` / `5xx`)

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted query parameters.",
    "details": [
      {
        "field": "query.page",
        "message": "page must be at least 1",
        "code": "too_small"
      }
    ]
  }
}
```

---

## 4. Validation errors

Request validation is implemented via `validateRequest({ params, query, body })` in [apps/api/src/middleware/validate.ts](../apps/api/src/middleware/validate.ts) using Zod:

- Validation failures return HTTP `400` with `error.code = "VALIDATION_ERROR"` and `error.details` as an array of `{ field, message, code }` objects prefixed with `params.`, `query.`, or `body.`.
- Because Express 5 exposes `req.query` as a read-only getter, parsed values are stored on `res.locals.validated` and read via `getValidated(res)` (never mutating `req.query`).

---

## 5. HTTP status codes

| Status | Meaning | Typical error code |
| --- | --- | --- |
| `200` | Successful read or update | — |
| `201` | Resource created | — |
| `204` | Successful action with no response body | — |
| `400` | Invalid request syntax or Zod validation failure | `VALIDATION_ERROR`, `INVALID_JSON`, `BAD_REQUEST` |
| `401` | Authentication required or invalid (Phase 05+) | `UNAUTHORIZED` |
| `403` | Insufficient permissions or denied CORS origin | `FORBIDDEN`, `CORS_ORIGIN_DENIED` |
| `404` | Unknown route or missing record (`P2025`) | `NOT_FOUND` |
| `409` | Uniqueness (`P2002`) or relationship (`P2003`) conflict | `CONFLICT`, `FOREIGN_KEY_CONFLICT` |
| `413` | Request body exceeds `REQUEST_BODY_LIMIT` | `PAYLOAD_TOO_LARGE` |
| `422` | Semantic domain validation failure | `UNPROCESSABLE_ENTITY` |
| `429` | Rate limit exceeded | `RATE_LIMIT_EXCEEDED` |
| `500` | Unexpected server error (safe generic message) | `INTERNAL_SERVER_ERROR` |
| `503` | Required dependency unavailable (`P1001`/`P1002`/readiness) | `SERVICE_UNAVAILABLE`, `SERVICE_NOT_READY` |

Failed requests never return HTTP `200`. Production responses never include stack traces, SQL statements, connection strings, or internal file paths.

---

## 6. Pagination and query parameters

Implemented in [apps/api/src/utils/pagination.ts](../apps/api/src/utils/pagination.ts):

- `page`: Positive integer, default `1`
- `limit`: Positive integer, default `20`, maximum `100`
- Invalid, negative, zero, decimal, non-numeric, or `> 100` values fail with `400 VALIDATION_ERROR`
- `q`: Optional trimmed search string (max `200` characters, empty coerced to `undefined`)
- `sortBy` / `sortOrder`: Created per feature via `createSortSchema(allowedFields)` using an explicit field allowlist (arbitrary column names are never accepted)

---

## 7. Request correlation and logging

[apps/api/src/middleware/request-logger.ts](../apps/api/src/middleware/request-logger.ts):

- Echoes a valid incoming `X-Request-Id` (`^[A-Za-z0-9._-]{1,64}$`) or generates a UUID v4, sets `res.locals.requestId`, and returns `X-Request-Id` in response headers.
- Logs structured JSON lines containing `timestamp`, `requestId`, `method`, sanitized `path` (excluding query strings), `statusCode`, and `durationMs`. Request bodies, credentials, and secrets are never logged.

---

## 8. Operational endpoints

### `GET /api/v1/health` (Liveness)

Indicates whether the Express process is running. Does **not** depend on PostgreSQL or FastAPI.

**Response (`200 OK`)**:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "aspras-api",
    "environment": "development",
    "timestamp": "2026-12-11T13:58:21.059Z"
  }
}
```

### `GET /api/v1/ready` (Full-system readiness)

Checks actual PostgreSQL connectivity (`SELECT 1` with `DB_HEALTH_TIMEOUT_MS`) and FastAPI health (`GET /health` with `INTELLIGENCE_TIMEOUT_MS`) concurrently.

- **When both dependencies are reachable (`200 OK`)**:

```json
{
  "success": true,
  "data": {
    "status": "ready",
    "service": "aspras-api",
    "checks": {
      "database": { "status": "up" },
      "intelligence": { "status": "up" }
    },
    "timestamp": "2026-12-11T13:58:21.089Z"
  }
}
```

- **When either dependency is unavailable (`503 Service Unavailable`)**:

```json
{
  "success": false,
  "error": {
    "code": "SERVICE_NOT_READY",
    "message": "One or more required services are unavailable.",
    "details": {
      "status": "degraded",
      "service": "aspras-api",
      "checks": {
        "database": { "status": "down" },
        "intelligence": { "status": "up" }
      },
      "timestamp": "2026-12-11T13:58:21.089Z"
    }
  }
}
```

Note: Liveness (`/health`) answers "is the Express process alive?", whereas readiness (`/ready`) answers "are both PostgreSQL and FastAPI reachable?". In future production deployments, a separate core-application readiness check may be considered if non-AI routes should remain ready during temporary intelligence-service restarts.

### Authentication endpoints (`/api/v1/auth/*`, Phase 05)

All state-changing endpoints enforce CSRF protection (`Origin`/`Referer`/`Sec-Fetch-Site`, `application/json`, and `X-CSRF-Token` matching `aspras_csrf` whenever a session cookie is present). See [authentication.md](authentication.md) for full details.

| Method | Endpoint | Auth required | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Public (rate-limited) | Authenticate `ACTIVE` user; sets `HttpOnly` session + CSRF cookies; returns `{ user }` |
| `GET` | `/api/v1/auth/me` | Session cookie | Returns sanitized `{ user }` (`Cache-Control: no-store`) or `401` |
| `POST` | `/api/v1/auth/logout` | Optional session (CSRF if cookie present) | Revokes server-side session and clears session + CSRF cookies |
| `POST` | `/api/v1/auth/activate-account` | Public + valid single-use token | Activates `INVITED` account with new password; requires subsequent sign-in |
| `POST` | `/api/v1/auth/forgot-password` | Public (rate-limited) | Returns generic `200` message; sends 30-min reset link for `ACTIVE` accounts |
| `POST` | `/api/v1/auth/reset-password` | Public + valid single-use token | Resets password for `ACTIVE` account and revokes all existing sessions |
| `POST` | `/api/v1/auth/change-password` | Session cookie + CSRF | Verifies current password, updates password, revokes all sessions, clears cookies |

### Organizational management endpoints (`/api/v1/faculties*`, `/api/v1/departments*`, Phase 06)

All endpoints require an authenticated `ACTIVE` `ADMIN` session (`401` unauthenticated, `403 ACCESS_DENIED` for `STAFF`); mutations also require CSRF protection. See [organization-management.md](organization-management.md).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/faculties` | Paginated faculty list (`page`, `limit`, `search`, `status`, `sortBy`, `sortOrder`) |
| `GET` | `/api/v1/faculties/:id` | Retrieve single faculty with department counts |
| `POST` | `/api/v1/faculties` | Create active faculty (`201`) |
| `PATCH` | `/api/v1/faculties/:id` | Edit faculty `name`, `code`, or `description` |
| `POST` | `/api/v1/faculties/:id/archive` | Archive faculty (blocked if active departments exist) |
| `POST` | `/api/v1/faculties/:id/restore` | Restore archived faculty (departments stay archived) |
| `GET` | `/api/v1/departments/summary` | Organizational summary metrics (`total`/`active`/`archived` faculties & departments) |
| `GET` | `/api/v1/departments` | Paginated department list (`page`, `limit`, `search`, `facultyId`, `status`, `sortBy`, `sortOrder`) |
| `GET` | `/api/v1/departments/:id` | Retrieve single department with parent faculty & staff counts |
| `POST` | `/api/v1/departments` | Create active department under an active faculty (`201`) |
| `PATCH` | `/api/v1/departments/:id` | Edit department (faculty reassignment blocked when linked staff exist) |
| `POST` | `/api/v1/departments/:id/archive` | Archive department (blocked if active or invited staff exist) |
| `POST` | `/api/v1/departments/:id/restore` | Restore archived department (requires active parent faculty) |

### Academic staff management endpoints (`/api/v1/staff*`, Phase 07)

All endpoints require an authenticated `ACTIVE` `ADMIN` session (`401` unauthenticated, `403 ACCESS_DENIED` for `STAFF`); `POST` and `PATCH` mutations also enforce CSRF protection. See [academic-staff-management.md](academic-staff-management.md).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/staff/summary` | Staff account counts (`totalStaff`, `activeAccounts`, `invitedAccounts`, `inactiveAccounts`) |
| `GET` | `/api/v1/staff` | Paginated staff directory (`page`, `limit`, `search`, `facultyId`, `departmentId`, `academicRank`, `status`, `sortBy`, `sortOrder`) |
| `GET` | `/api/v1/staff/:id` | Retrieve single staff member with timestamps and computed `eligibility` flags |
| `POST` | `/api/v1/staff` | Atomically create `INVITED` `STAFF` user + `AcademicStaff` profile (`201`) and optionally send activation email |
| `PATCH` | `/api/v1/staff/:id` | Edit administrator-controlled official fields (email editable only prior to activation) |
| `POST` | `/api/v1/staff/:id/invite` | Send or resend activation invitation (`INVITED` only, 60-second backend cooldown) |
| `POST` | `/api/v1/staff/:id/deactivate` | Deactivate staff account and atomically revoke all sessions and unused tokens |
| `POST` | `/api/v1/staff/:id/reactivate` | Reactivate `INACTIVE` staff account (requires active department and parent faculty; restores `ACTIVE` or `INVITED`) |

Domain error codes returned by `/api/v1/staff*`: `STAFF_NOT_FOUND` (`404`), `STAFF_ID_EXISTS` (`409`), `EMAIL_EXISTS` (`409`), `DEPARTMENT_NOT_ELIGIBLE` (`409`), `STAFF_EMAIL_CHANGE_RESTRICTED` (`409`), `STAFF_ACCOUNT_STATE_CONFLICT` (`409`), `STAFF_INVITATION_NOT_ALLOWED` (`409`), `STAFF_REACTIVATION_BLOCKED` (`409`), `INVITATION_RATE_LIMITED` (`429`).

### Academic staff self-managed profile & taxonomy endpoints (`/api/v1/staff/me*`, `/api/v1/research/areas`, Phase 08)

All `/api/v1/staff/me*` endpoints require an authenticated `ACTIVE` `STAFF` session (`401` unauthenticated, `403 ACCESS_DENIED` for `ADMIN`) and derive ownership strictly from `req.auth.user.id`. Mutations enforce CSRF protection (`PUT /api/v1/staff/me/photo` accepts `multipart/form-data` with field `photo`). See [academic-profile.md](academic-profile.md).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/staff/me` | Retrieve own academic profile, preferences, public eligibility, and completeness |
| `PATCH` | `/api/v1/staff/me` | Update `biography`, `orcid`, and/or `googleScholarUrl` (rejects official fields with `403 PROFILE_FIELD_NOT_EDITABLE`) |
| `PATCH` | `/api/v1/staff/me/preferences` | Update `isProfilePublic` and/or `publicEmail` |
| `GET` | `/api/v1/staff/me/preview` | Retrieve safe owner-only public-profile preview projection |
| `PUT` | `/api/v1/staff/me/photo` | Upload/replace profile photograph (JPG/PNG/WebP ≤ 2 MB → stripped ≤ 512×512 WebP) |
| `GET` | `/api/v1/staff/me/photo` | Stream authenticated owner's profile photograph (`image/webp`, private cache) |
| `DELETE` | `/api/v1/staff/me/photo` | Remove profile photograph and delete stored file |
| `GET` | `/api/v1/staff/me/qualifications` | List own academic qualifications |
| `POST` | `/api/v1/staff/me/qualifications` | Add qualification (`201`) |
| `PATCH` | `/api/v1/staff/me/qualifications/:id` | Edit own qualification (ownership-scoped) |
| `DELETE` | `/api/v1/staff/me/qualifications/:id` | Remove own qualification (`204`, ownership-scoped) |
| `GET` | `/api/v1/staff/me/research-interests` | List own declared manual research interests |
| `PUT` | `/api/v1/staff/me/research-interests` | Atomically replace declared manual research interests (max 15) |
| `GET` | `/api/v1/research/areas` | List active research taxonomy entries (`search`, `page`, `limit`; any authenticated user) |

Domain error codes returned by Phase 08 endpoints: `STAFF_PROFILE_NOT_FOUND` (`404`), `PROFILE_FIELD_NOT_EDITABLE` (`403`), `QUALIFICATION_NOT_FOUND` (`404`), `DUPLICATE_QUALIFICATION` (`409`), `INVALID_RESEARCH_AREA` (`400`), `RESEARCH_INTEREST_LIMIT_EXCEEDED` (`400`), `INVALID_ORCID` (`400`), `INVALID_PROFESSIONAL_URL` (`400`), `INVALID_IMAGE` (`400`), `FILE_TOO_LARGE` (`413`), `PHOTO_NOT_FOUND` (`404`), `MEDIA_STORAGE_ERROR` (`500`).

### Research publication management endpoints (`/api/v1/publications/*`, Phase 09)

Staff endpoints (`/me*`, `/authors/options`) require `ACTIVE` `STAFF` authentication; administrator endpoints (`/admin*`) require `ACTIVE` `ADMIN` authentication; all state-changing routes enforce CSRF protection. See [publication-management.md](publication-management.md).

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/publications/me/summary` | `STAFF` | Staff publication management counts |
| `GET` | `/api/v1/publications/me` | `STAFF` | Paginated own & authorized co-authored list |
| `GET` | `/api/v1/publications/me/:id` | `STAFF` | Authorized publication details |
| `POST` | `/api/v1/publications/me` | `STAFF` + CSRF | Create `DRAFT` (`201`) |
| `PATCH` | `/api/v1/publications/me/:id` | `STAFF` + CSRF | Edit owned `DRAFT` or `REJECTED` publication |
| `DELETE` | `/api/v1/publications/me/:id` | `STAFF` + CSRF | Delete owned `DRAFT` (`204`) |
| `POST` | `/api/v1/publications/me/:id/submit` | `STAFF` + CSRF | Validate complete record & submit/resubmit (`PENDING`) |
| `POST` | `/api/v1/publications/me/duplicate-check` | `STAFF` + CSRF | Privacy-safe DOI / title+year duplicate advisory check |
| `GET` | `/api/v1/publications/authors/options` | `STAFF` | Active internal staff lookup for authorship attribution |
| `GET` | `/api/v1/publications/admin/summary` | `ADMIN` | Submitted publication review counts (excludes drafts) |
| `GET` | `/api/v1/publications/admin` | `ADMIN` | Paginated review queue (default `PENDING`, oldest first) |
| `GET` | `/api/v1/publications/admin/:id` | `ADMIN` | Review details including duplicate indicators & history |
| `POST` | `/api/v1/publications/admin/:id/verify` | `ADMIN` + CSRF | Atomically verify `PENDING` submission (`expectedRevision`, `notes?`) |
| `POST` | `/api/v1/publications/admin/:id/reject` | `ADMIN` + CSRF | Atomically reject `PENDING` submission (`expectedRevision`, `reason`) |

Domain error codes returned by Phase 09 endpoints: `PUBLICATION_NOT_FOUND` (`404`), `PUBLICATION_ACCESS_DENIED` (`403`), `PUBLICATION_NOT_EDITABLE` (`409`), `PUBLICATION_NOT_SUBMITTABLE` (`409`), `PUBLICATION_NOT_DELETABLE` (`409`), `PUBLICATION_DOI_EXISTS` (`409`), `INVALID_PUBLICATION_AUTHOR` (`400`), `SUBMITTER_AUTHOR_REQUIRED` (`400`), `PUBLICATION_ALREADY_REVIEWED` (`409`), `PUBLICATION_REVISION_CONFLICT` (`409`), `REJECTION_REASON_REQUIRED` (`400`).

### Public homepage discovery endpoints (`/api/v1/public/*`, Phase 10)

Public endpoints do **not** require authentication and return the exact same privacy-safe projection regardless of requester role. See [public-homepage.md](public-homepage.md).

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/public/home` | Public institutional statistics, active research areas (≤8), featured public academic staff (≤6), recent verified publications (≤6), and active faculties (≤6) (`Cache-Control: no-store`) |
| `GET` | `/api/v1/public/staff` | Public academic staff directory supporting `mode=standard\|intelligent` (`q` up to 300 chars), structured filters (`facultyId`, `departmentId`, `rank`, `specialization`, `researchArea`, `publicationResearchAreaId`), Weighted RRF hybrid ranking + exact-name priority, evidence-grounded `matchEvidence`, graceful fallback metadata (`search`), targeted intelligent-search rate limiting, and `Cache-Control: no-store` |
| `GET` | `/api/v1/public/staff/:id/photo` | Stream publicly eligible staff photograph (`image/webp`, `Cache-Control: no-cache, max-age=0`); returns `404 PHOTO_NOT_FOUND` for private, inactive, invited, or missing staff |

### Individual & Institutional Analytics Endpoints (Phase 17)

Authenticated analytics endpoints compute all statistics directly from PostgreSQL inside `RepeatableRead` transactions (never invoking Python FastAPI) and return `Cache-Control: private, no-store`. See [analytics-metric-dictionary.md](analytics-metric-dictionary.md) and [individual-and-institutional-analytics.md](individual-and-institutional-analytics.md).

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/staff/me/dashboard` | `STAFF` | Session-scoped identity, affiliation, 8-section completeness, verified authored vs. owned submission metrics, recent submissions, and 5-year trend |
| `GET` | `/api/v1/staff/me/analytics` | `STAFF` | Year-filtered (`startYear`, `endYear`) individual verified trends, types, overlapping confirmed research areas, classification coverage, separate declared interests, and privacy-safe co-authors |
| `GET` | `/api/v1/staff/me/analytics/export` | `STAFF` | Formula-safe RFC 4180 CSV export (`reportType=verified_publications\|research_areas\|coauthors`) |
| `GET` | `/api/v1/admin/dashboard` | `ADMIN` | Institutional academic staff population by status/visibility, active units, completeness buckets, actionable review queues, and verified research overview |
| `GET` | `/api/v1/admin/analytics/filters` | `ADMIN` | Filter metadata (year bounds, faculties, departments, ranks, publication types, research areas) |
| `GET` | `/api/v1/admin/analytics/staff` | `ADMIN` | Scoped staff counts by status, faculty, department, rank, highest qualification tier, overlapping specializations, and completeness gaps |
| `GET` | `/api/v1/admin/analytics/research` | `ADMIN` | Scoped unique verified publications, internal authorship credits, trend, types, and overlapping faculty/department participation (same-author matching) |
| `GET` | `/api/v1/admin/analytics/research-areas` | `ADMIN` | Overlapping confirmed research area distribution, classification coverage, top-5 annual area trend, and faculty breakdown |
| `GET` | `/api/v1/admin/analytics/collaboration` | `ADMIN` | Verified undirected internal co-author pairs, cross-department/cross-faculty counts, and cross-unit pairs (Phase 16 recommendations excluded) |
| `GET` | `/api/v1/admin/analytics/intelligence` | `ADMIN` | Compatible stored vector readiness, durable `IntelligenceJob` statuses, and classification run review coverage |
| `GET` | `/api/v1/admin/analytics/export` | `ADMIN` | Formula-safe institutional CSV export (`reportType=academic_staff_summary\|verified_publications_summary\|research_area_distribution\|faculty_participation\|department_participation\|coauthorship_summary`) |

---

## 9. FastAPI integration boundaries

[apps/api/src/integrations/intelligence.client.ts](../apps/api/src/integrations/intelligence.client.ts) communicates exclusively with the configured internal `INTELLIGENCE_URL` (never user-supplied URLs), enforces `INTELLIGENCE_TIMEOUT_MS`, validates the `/health` JSON response with Zod, and classifies failures into typed `IntelligenceClientError` kinds (`TIMEOUT`, `UNREACHABLE`, `HTTP_ERROR`, `INVALID_RESPONSE`) without leaking internal details to clients.

---

## 10. Environment variables (`apps/api/.env.example`)

Validated at startup by [apps/api/src/config/env.ts](../apps/api/src/config/env.ts) using Zod (startup errors list invalid keys without printing secret values):

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `HOST` | `127.0.0.1` | Bind host for HTTP listener |
| `PORT` | `4000` | HTTP listener port |
| `WEB_ORIGIN` | `http://localhost:3000` | Default frontend origin |
| `CORS_ALLOWED_ORIGINS` | `WEB_ORIGIN` | Comma-separated allowed origins (wildcard `*` rejected because `credentials: true` is enabled) |
| `REQUEST_BODY_LIMIT` | `1mb` | JSON payload size cap |
| `TRUST_PROXY` | `false` | Conservative reverse-proxy trust (`1` hop when `true`) |
| `DATABASE_URL` | *(required)* | PostgreSQL connection string |
| `TEST_DATABASE_URL` | *(optional)* | Isolated `*_test` PostgreSQL URL for DB integration tests |
| `DB_HEALTH_TIMEOUT_MS` | `3000` | Timeout for PostgreSQL readiness query |
| `INTELLIGENCE_URL` | `http://127.0.0.1:8000` | Internal FastAPI base URL |
| `INTELLIGENCE_TIMEOUT_MS` | `3000` | Timeout for FastAPI HTTP requests |

---

## 11. Planned feature namespaces (not yet implemented)

| Namespace | Target phase(s) | Status |
| --- | --- | --- |
| `/api/v1/auth` | Phase 05 | **Implemented** |
| `/api/v1/faculties`, `/api/v1/departments` | Phase 06 | **Implemented** |
| `/api/v1/public` | Phases 10, 11, 12, 15 | **Implemented** (homepage, conventional & intelligent staff directory/profiles, publication directory/details) |
| `/api/v1/staff` | Phases 07, 08 | **Implemented** (admin management & self-profile `/me*`) |
| `/api/v1/publications` | Phases 09, 14 | **Implemented** (staff management, admin review & confirmed intelligence readback) |
| `/api/v1/research` | Phases 08, 13, 14 | **Implemented** (taxonomy listing `/areas` & admin `/admin/research-areas*`) |
| `/api/v1/public/staff?mode=intelligent` | Phase 15 | **Implemented** (hybrid semantic + conventional staff search with fallback) |
| `/api/v1/staff/me/collaborators*` | Phase 16 | **Implemented** (`STAFF`-only hybrid collaborator recommendations & filters, `Cache-Control: private, no-store`) |
| `/api/v1/staff/me/dashboard`, `/api/v1/staff/me/analytics*`, `/api/v1/admin/dashboard`, `/api/v1/admin/analytics/*` | Phase 17 | **Implemented** (individual & institutional descriptive analytics + formula-safe CSV exports, `Cache-Control: private, no-store`) |
| `/api/v1/settings` | Phases 05, 08 | **Implemented** under `/api/v1/auth/password` & `/api/v1/staff/me/preferences` |
