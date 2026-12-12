# ASPRAS academic staff profile

This document describes the Phase 08 self-managed academic staff profile and privacy module across Express (`apps/api`), PostgreSQL/Prisma, local media storage, and Next.js (`apps/web`). For Phase 13 automatic `ACADEMIC_PROFILE` / `STAFF_RESEARCH_EXPERTISE` embedding triggers and privacy-revocation invalidation wired into profile updates and visibility switches, see [intelligent-research-engine.md](intelligent-research-engine.md).

---

## 1. Profile module overview

Phase 08 (and expanded during the Phase 00–10 Product Alignment milestone) implements the authenticated academic staff profile workspace on the two existing staff portal routes:

- `/dashboard/profile` — Comprehensive tabbed academic profile (`Overview`, `Qualifications`, `Teaching & Expertise`, `Experience & Achievements`, `Research`) with identity header, 8-section completeness progress, read-only official information, biography, qualifications, areas of specialization, teaching interests, courses taught, academic/professional experience, achievements & memberships, research interests, verified publication summary, professional links & campus office location, photograph management, and a private public-profile preview sheet.
- `/dashboard/settings` — Public profile visibility, institutional email visibility, and campus office location privacy switches alongside the existing Phase 05 change-password security form.

No new MVP page routes are introduced; all 26 approved routes remain unchanged, and `/admin/settings` remains unaffected.

---

## 2. Administrator-controlled fields

Academic staff may view, but cannot modify, official institutional fields owned by university administrators (established in Phase 07):

- `staffCode`, `academicTitle`, `firstName`, `middleName`, `lastName`
- `email` (institutional login identity)
- `departmentId` / `department`, `faculty`
- `academicRank`
- `role`, `status`, `passwordHash`, `userId`, `id`

Any attempt to submit these fields to `PATCH /api/v1/staff/me` or `PATCH /api/v1/staff/me/preferences` is rejected by `assertNoRestrictedProfileFields()` with HTTP `403 PROFILE_FIELD_NOT_EDITABLE`.

---

## 3. Staff-controlled fields

Academic staff may manage their own comprehensive professional profile information:

- Profile photograph (`photoUrl` opaque storage key)
- Plain-text professional biography (`biography`)
- Areas of specialization (`specializations`, up to 15 normalized tags, via `PATCH /api/v1/staff/me` or `PUT /api/v1/staff/me/specializations`)
- Academic qualifications (`Qualification` records via `/api/v1/staff/me/qualifications*`)
- Teaching interests (`teachingInterests`, up to 15 normalized tags) and courses taught (`CourseTaught` records via `/api/v1/staff/me/courses*`)
- Academic and professional experience (`StaffExperience` records via `/api/v1/staff/me/experience*`)
- Professional achievements and memberships (`StaffAchievement` records via `/api/v1/staff/me/achievements*`)
- Manually declared research interests (`StaffResearchInterest` with `source = MANUAL`, `isConfirmed = true`, via `/api/v1/staff/me/research-interests`)
- Self-reported ORCID identifier (`orcid`), Google Scholar profile URL (`scholarUrl`), academic website URL (`websiteUrl`, HTTPS public domain), and optional campus office location (`officeLocation`)
- Visibility preferences (`isProfilePublic`, `publicEmail`, `publicOfficeLocation`)

### Revised Profile Completeness Weights (100% total)

| Section | Weight | Completion Rule |
| --- | --- | --- |
| Profile photograph | 10% | Valid uploaded photograph |
| Professional biography | 15% | Trimmed plain-text biography ≥ 50 chars |
| Areas of specialization | 20% | ≥ 1 declared specialization |
| Academic qualifications | 20% | ≥ 1 qualification record |
| Teaching profile | 10% | ≥ 1 teaching interest OR ≥ 1 course taught |
| Academic / professional experience | 10% | ≥ 1 experience record |
| Research interests | 10% | ≥ 1 confirmed manual research interest |
| Professional links | 5% | Valid ORCID, Google Scholar URL, OR academic website URL |

Professional achievements are optional enrichment and do not penalize completeness. All nested resources (`qualifications`, `courses`, `experience`, `achievements`) enforce ownership strictly via `WHERE id = $id AND staff_id = $staffId` derived from `req.auth.user.id`, returning `404` for any other staff member's record ID.

---

## 4. Resource ownership enforcement

All self-service profile endpoints live under `/api/v1/staff/me*`, mounted **before** `/api/v1/staff/:id` in [staff.routes.ts](../apps/api/src/modules/staff/staff.routes.ts):

- Require `authenticate` (valid `ACTIVE` session) followed by `authorize(Role.STAFF)`.
- Resolve the target `AcademicStaff` record strictly from `req.auth.user.id` (never trusting any client-supplied staff ID).
- Administrators without a staff profile receive `403 ACCESS_DENIED` on `/api/v1/staff/me*`, while continuing to access `/api/v1/staff/:id` under `authorize(Role.ADMIN)`.
- Nested qualification mutations (`PATCH`/`DELETE /api/v1/staff/me/qualifications/:id`) scope every query with `WHERE id = $id AND staff_id = $staffId`, returning `404 QUALIFICATION_NOT_FOUND` for another user's ID without leaking record existence.

---

## 5. Biography management

- Plain text only (no rich-text editor, no raw HTML); paragraph breaks (`\n`) are preserved and rendered safely as text.
- Optional, trimmed, maximum **2,000** characters, rejects disallowed control characters, never silently truncated.
- Clearing the biography stores `null`.

---

## 6. Qualification management

Reuses the Phase 04 `Qualification` model (`degree`, `fieldOfStudy`, `institution`, `year`, optional `description`):

- Validation: `degree` (1–100 chars), `fieldOfStudy` (1–150 chars), `institution` (1–200 chars), `year` (integer `1950`..current UTC year; no future completion years), `description` (optional, ≤ 500 chars).
- Duplicate prevention: Rejects exact case-insensitive duplicate `(degree, fieldOfStudy, institution, year)` entries on the same staff profile (`409 DUPLICATE_QUALIFICATION`), while permitting multiple distinct degrees from the same institution.
- Displayed most recent year first. Qualifications are **self-reported** and are never labeled as institutionally verified.

---

## 7. Research interest relationships

Reuses `ResearchArea` (active controlled taxonomy retrieved via `GET /api/v1/research/areas`) and `StaffResearchInterest`:

- `PUT /api/v1/staff/me/research-interests` accepts `{ researchAreaIds: string[] }` (deduplicated, empty array permitted, max **15** manually declared interests; exceeding returns `400 RESEARCH_INTEREST_LIMIT_EXCEEDED`).
- Executes atomically inside a Prisma transaction: verifies all IDs exist and have `isActive = true` (`400 INVALID_RESEARCH_AREA` rolls back completely without partially clearing existing interests), replaces only `source = MANUAL` links, preserves any future `source = MODEL` suggestions, and never deletes `ResearchArea` rows or other staff members' interests.

---

## 8. Professional identifier validation

Implemented in [profile-validators.ts](../apps/api/src/modules/staff/profile-validators.ts) and mirrored in [schemas.ts](../apps/web/src/features/profile/schemas.ts):

- **ORCID**: Accepts canonical `XXXX-XXXX-XXXX-XXXX` or `https://orcid.org/XXXX-XXXX-XXXX-XXXX`, validates format and ISO/IEC 7064 Mod 11-2 checksum (including trailing `X`), normalizes to canonical `XXXX-XXXX-XXXX-XXXX`, and renders `https://orcid.org/<id>`. Invalid inputs return `400 INVALID_ORCID`.
- **Google Scholar URL**: Requires `https:` scheme, rejects embedded credentials/ports, validates hostname against `/^scholar\.google(\.[a-z]{2,3}){1,2}$/i` (blocking lookalike domains), requires `/citations` path and valid `user` query parameter, and normalizes to `https://<host>/citations?user=<id>`. Invalid inputs return `400 INVALID_PROFESSIONAL_URL`.
- Neither identifier triggers outbound HTTP requests from Express (no SSRF, no ORCID/Scholar scraping), and both are treated strictly as **self-reported** professional links rather than verified identity claims.

---

## 9. Profile photograph validation

Implemented in [image-processor.ts](../apps/api/src/integrations/storage/image-processor.ts) using `multer` (memory storage, `files: 1`, `fileSize: maxBytes`) and `sharp`:

- Accepts JPEG, PNG, and WebP up to `PROFILE_IMAGE_MAX_BYTES` (default **2 MB**, returning `413 FILE_TOO_LARGE` when exceeded).
- Validates raw file magic bytes (`FF D8 FF`, PNG header, `RIFF....WEBP`) **and** decodes via `sharp` with `limitInputPixels: 25_000_000` and dimension bounds (`16px`–`8000px`). Rejects SVG, HTML, spoofed extensions, corrupted payloads, and multi-file uploads (`400 INVALID_IMAGE`).
- Auto-rotates EXIF, strips all EXIF/XMP/GPS metadata, center-crops to a square up to **512×512 px** without upscaling, and re-encodes to WebP.

---

## 10. Photograph storage architecture

Defined behind the `ProfilePhotoStorage` interface in [profile-photo.storage.ts](../apps/api/src/integrations/storage/profile-photo.storage.ts):

- Development uses `LocalProfilePhotoStorage`, storing images under `PROFILE_IMAGE_STORAGE_PATH` (default gitignored `.local-uploads/profile-photos`) using generated UUID keys (`<uuid>.webp`, `0700` dir, `0600` files, atomic temp-write + rename).
- Original user-provided filenames are never used, and keys are validated strictly against `^[0-9a-f-]{36}\.webp$` plus resolved-path prefix containment to prevent path traversal.
- **Production limitation**: Local disk storage is for development only and is unsuitable for ephemeral production containers; Phase 19 will supply an object-storage adapter implementing `ProfilePhotoStorage`.

---

## 11. File access protection

- Uploaded photographs are **not** served from a public static directory.
- `GET /api/v1/staff/me/photo` requires an authenticated `ACTIVE` `STAFF` session, resolves `photoUrl` strictly from `req.auth.user.id`, and streams with `Content-Type: image/webp`, `Cache-Control: private, no-cache`, `X-Content-Type-Options: nosniff`, and `Cross-Origin-Resource-Policy: same-origin`.
- Internal filesystem paths and raw storage keys are never returned in API responses (`toAuthUser` and `toSelfProfileDto` expose only `/api/v1/staff/me/photo?v=<tag>`).
- In Phase 10, `GET /api/v1/public/staff/:id/photo` serves a staff member's photograph **only** when their account is currently `ACTIVE`, `Role.STAFF`, and `isProfilePublic = true` (returning `404` otherwise, with `Cache-Control: no-cache, max-age=0`). See [public-homepage.md](public-homepage.md).

---

## 12. Photograph replacement and cleanup

1. Validate and transcode the new upload to WebP.
2. Stage the new file under a new UUID key.
3. Lock the `academic_staff` row (`SELECT ... FOR UPDATE`) and update `photo_url` inside a Prisma transaction.
4. If the database update fails, remove the newly staged file and preserve the previous valid photograph.
5. Only after the database transaction commits, remove the superseded `previousKey` best-effort.
6. On `DELETE /api/v1/staff/me/photo`, lock the row, set `photo_url = null`, and remove the stored file after commit.

Any rare orphaned file left by a process crash between step 2 and step 4 can be reconciled by comparing stored keys against `academic_staff.photo_url` during maintenance cleanup.

---

## 13. Profile completeness formula

Derived deterministically from persisted profile state in [profile-completeness.ts](../apps/api/src/modules/staff/profile-completeness.ts) (never stored as a mutable column, never used as an authorization gate):

| Section key | Criterion | Weight |
| --- | --- | --- |
| `photo` | Valid persisted profile photograph key | 10% |
| `biography` | Persisted biography with ≥ 50 trimmed characters | 20% |
| `qualifications` | At least 1 qualification | 25% |
| `researchInterests` | At least 1 confirmed `MANUAL` research interest | 25% |
| `orcid` | Persisted valid-format + valid-checksum ORCID | 10% |
| `googleScholarUrl` | Persisted valid HTTPS Google Scholar `/citations` URL | 10% |
| **Total** | Sum of completed weights | **100%** |

Multiple qualifications or research interests do not inflate their respective weights. Phase 17 dashboard widgets can reuse `calculateProfileCompleteness()` directly.

---

## 14. Profile visibility rules

- Migration [20260801000000_phase08_academic_profile/migration.sql](../apps/api/prisma/migrations/20260801000000_phase08_academic_profile/migration.sql) sets `academic_staff.is_profile_public` default to **`false`** (private by default) for newly created profiles without silently altering previously persisted rows.
- The [legacy privacy migration](../apps/api/prisma/migrations/20261001000000_phase10_legacy_profile_privacy/migration.sql) makes profiles created before private-by-default was enabled private. The earlier schema recorded visibility without recording how it was set, so affected staff can opt in again in account settings.
- Public directory eligibility requires **both** `User.status === "ACTIVE"` and `AcademicStaff.isProfilePublic === true`.
- Completeness score never blocks profile visibility, and visibility never alters account `status`.

---

## 15. Institutional email visibility rules

- `AcademicStaff.publicEmail` defaults to **`false`** (hidden).
- Effective public email visibility is `User.status === "ACTIVE" && isProfilePublic === true && publicEmail === true`.
- Changing `publicEmail` never alters login email, password reset delivery, or administrator management. When `isProfilePublic === false`, the stored `publicEmail` preference is retained for later, while effective public exposure remains `false`.

---

## 16. Public-profile projection

`toPublicProfilePreviewDto()` in [profile.mapper.ts](../apps/api/src/modules/staff/profile.mapper.ts) powers `GET /api/v1/staff/me/preview`:

- Exposes only public-safe academic fields (`displayName`, `academicTitle`, `academicRank`, `department`, `faculty`, `photoUrl`, `biography`, `qualifications`, `researchInterests`, `orcid`, `orcidUrl`, `googleScholarUrl`, and `institutionalEmail` only when `effectiveEmailVisible === true`).
- Explicitly omits `userId`, `staffCode`, `passwordHash`, session/token metadata, login timestamps, and administrative invitation metadata.
- Accessible solely to the authenticated profile owner during Phase 08; opening the preview never publishes the profile.

---

## 17. Historical authorship privacy boundaries

Setting `isProfilePublic = false` never deletes publications, removes `PublicationAuthor` rows, alters verification status, or removes institutional analytics totals. Verified scholarly authorship attribution remains governed by the future Phase 11 public publication policy, while private staff profiles cannot be traversed to expose private profile details.

---

## 18. Future intelligent discovery privacy requirements

For Phases 13–16:

- Public semantic expertise search and public recommendations must exclude `isProfilePublic = false` and non-`ACTIVE` staff records from search results, snippets, similarity matches, and summaries.
- Authenticated collaborator discovery uses the same conservative default (excluding private and inactive staff profiles) unless an explicit internal discoverability setting is approved later.
- Changes to biography or research interests will serve as future embedding-refresh triggers in Phase 13+; no embeddings are generated in Phase 08.

---

## 19. API endpoints

All `/api/v1/staff/me*` endpoints require `ACTIVE` `STAFF` authentication; mutations enforce CSRF (`Origin`/`Referer`/`Sec-Fetch-Site`, `X-CSRF-Token`, `application/json` or `multipart/form-data` on `PUT /staff/me/photo`).

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/staff/me` | `STAFF` | Retrieve own full academic profile & completeness |
| `PATCH` | `/api/v1/staff/me` | `STAFF` + CSRF | Update `biography`, `orcid`, `googleScholarUrl` |
| `PATCH` | `/api/v1/staff/me/preferences` | `STAFF` + CSRF | Update `isProfilePublic` and/or `publicEmail` |
| `GET` | `/api/v1/staff/me/preview` | `STAFF` | Retrieve safe public-profile preview projection |
| `PUT` | `/api/v1/staff/me/photo` | `STAFF` + CSRF | Upload/replace photograph (`multipart/form-data`, field `photo`) |
| `GET` | `/api/v1/staff/me/photo` | `STAFF` | Stream own photograph (`image/webp`, private cache) |
| `DELETE` | `/api/v1/staff/me/photo` | `STAFF` + CSRF | Remove photograph and stored file |
| `GET` | `/api/v1/staff/me/qualifications` | `STAFF` | List own qualifications |
| `POST` | `/api/v1/staff/me/qualifications` | `STAFF` + CSRF | Add qualification (`201`) |
| `PATCH` | `/api/v1/staff/me/qualifications/:id` | `STAFF` + CSRF | Edit own qualification |
| `DELETE` | `/api/v1/staff/me/qualifications/:id` | `STAFF` + CSRF | Remove own qualification (`204`) |
| `GET` | `/api/v1/staff/me/research-interests` | `STAFF` | List own declared manual research interests |
| `PUT` | `/api/v1/staff/me/research-interests` | `STAFF` + CSRF | Atomically replace declared manual research interests |
| `GET` | `/api/v1/research/areas` | Authenticated | List active controlled research taxonomy entries |

---

## 20. Request and response examples

### `PATCH /api/v1/staff/me`

```json
{
  "biography": "Senior Lecturer researching dependable software engineering and applied machine learning.",
  "orcid": "https://orcid.org/0000-0002-1825-0097",
  "googleScholarUrl": "https://scholar.google.com/citations?user=AminaBello01"
}
```

### `PUT /api/v1/staff/me/research-interests`

```json
{
  "researchAreaIds": [
    "60000000-0000-4000-8000-000000000001",
    "60000000-0000-4000-8000-000000000002"
  ]
}
```

### `PATCH /api/v1/staff/me/preferences`

```json
{
  "isProfilePublic": true,
  "publicEmail": false
}
```

---

## 21. Frontend component organization

- **Service**: [apps/web/src/services/profile.service.ts](../apps/web/src/services/profile.service.ts)
- **Feature (`apps/web/src/features/profile/`)**:
  - `types.ts`, `schemas.ts`, `query-keys.ts`, `hooks/use-profile.ts`
  - `components/academic-profile.tsx`, `profile-header.tsx`, `profile-completeness.tsx`, `profile-photo-editor.tsx`, `official-information.tsx`, `biography-section.tsx`, `qualifications-section.tsx`, `qualification-dialog.tsx`, `research-interests-section.tsx`, `research-interests-editor.tsx`, `professional-links-section.tsx`, `public-profile-preview.tsx`, `profile-visibility-settings.tsx`
- **Routes**:
  - [apps/web/src/app/(staff)/dashboard/profile/page.tsx](../apps/web/src/app/(staff)/dashboard/profile/page.tsx)
  - [apps/web/src/app/(staff)/dashboard/settings/page.tsx](../apps/web/src/app/(staff)/dashboard/settings/page.tsx)

---

## 22. TanStack Query integration

Query keys in [query-keys.ts](../apps/web/src/features/profile/query-keys.ts): `profileKeys.me()`, `profileKeys.preview()`, `researchAreaKeys.list(params)`.

- Profile/preference mutations update `profileKeys.me()` directly and invalidate `profileKeys.preview()`.
- Photo upload/remove mutations also invalidate `AUTH_ME_QUERY_KEY` so the dashboard header avatar updates immediately.
- Qualification and research interest mutations invalidate `profileKeys.me()` and `profileKeys.preview()` so completeness recalculates from persisted backend state.
- Logout clears the entire TanStack Query cache via `useLogout()`.

---

## 23. Environment configuration

Added to [apps/api/src/config/env.ts](../apps/api/src/config/env.ts) and [apps/api/.env.example](../apps/api/.env.example):

- `PROFILE_IMAGE_STORAGE_PROVIDER=local`
- `PROFILE_IMAGE_STORAGE_PATH=.local-uploads/profile-photos` (excluded from Git in `.gitignore`)
- `PROFILE_IMAGE_MAX_BYTES=2097152` (2 MB)

---

## 24. Testing instructions

```bash
pnpm --filter @aspras/api test      # Runs profile.test.ts (validators, completeness, real sharp/storage security, Journeys A–F)
TEST_DATABASE_URL="postgresql://aspras:aspras@127.0.0.1:5432/aspras_test" pnpm --filter @aspras/api test:db
pnpm --filter @aspras/web test
pnpm typecheck && pnpm lint && pnpm build
```

---

## 25. Known limitations

- Local filesystem photograph storage is development-only; production deployments require durable object storage (Phase 19).
- Qualifications, ORCID, and Google Scholar URLs are self-reported and not externally verified.
- No interactive image cropper is included in the MVP (center-square crop up to 512×512 is applied automatically).
- Concurrent edits to the same profile text section use simple last-write-wins semantics (section-scoped `PATCH` ensures editing biography never overwrites links or preferences).

---

## 26. Phase 09 integration requirements

Phase 09 ([publication-management.md](publication-management.md)) associates staff submissions and internal authorship with `req.auth.user.academicStaffId`, enforces `authorize(Role.STAFF)` / `authorize(Role.ADMIN)` and resource ownership, and preserves historical publication authorship regardless of profile visibility (`isProfilePublic`) or account deactivation.

---

## 27. Future Phase 11 public directory requirements

Phase 11 public directory endpoints (`/api/v1/public/staff*` or public `/staff` views) must reuse `computePublicEligibility()` / `toPublicProfilePreviewDto()` semantics: return only `User.status = ACTIVE` and `isProfilePublic = true` records, expose institutional email only when `publicEmail = true`, and serve public profile photographs only for eligible public profiles.

---

## 28. Future Phase 13–16 intelligence integration requirements

Phases 13–16 will consume persisted `biography`, confirmed `StaffResearchInterest` links, and verified publications to construct staff research embeddings and expertise indices, strictly filtering out private (`isProfilePublic = false`) and inactive accounts from public semantic search and default collaborator recommendations.
