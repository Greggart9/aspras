# ASPRAS research publication management

This document describes the Phase 09 research publication lifecycle across Express (`apps/api`), PostgreSQL/Prisma, and Next.js (`apps/web`). For the public verified publication directory and detail experience (`/publications` and `/publications/[id]`), see [public-research-publication-directory.md](public-research-publication-directory.md). For Phase 13 post-verification `PUBLICATION` embedding triggers and dependent staff expertise refresh, see [intelligent-research-engine.md](intelligent-research-engine.md).

---

## 1. Module overview

Phase 09 implements end-to-end research publication management for academic staff and university administrators across the five existing MVP routes:

- `/dashboard/publications` — Staff publication directory, summary counts, relationship tabs (`All authorized`, `Submitted by me`, `Co-authored`), search, filters, sorting, and status-aware row actions.
- `/dashboard/publications/new` — Single-page publication creation form supporting draft saving and direct submission for verification.
- `/dashboard/publications/[id]/edit` — Editable correction/draft view for owned `DRAFT` / `REJECTED` records, and read-only publication details for `PENDING`, `VERIFIED`, or co-authored records.
- `/admin/publications` — Administrator review queue (defaulting to `PENDING`, oldest submissions first) with summary counts, status tabs, and submitter faculty/department filters.
- `/admin/publications/[id]` — Administrator review details page with metadata inspection, duplicate indicators, review history, and revision-checked verification/rejection dialogs.

All 26 approved MVP routes remain unchanged.

---

## 2. Publication data model

Reuses `Publication`, `PublicationAuthor`, and `PublicationReview` from Phase 04 with additive Phase 09 migration [20260901000000_phase09_publication_management/migration.sql](../apps/api/prisma/migrations/20260901000000_phase09_publication_management/migration.sql):

- **`Publication`**: `id`, `title`, nullable `abstract`, `type`, nullable `year` (for drafts), nullable `venue` (for drafts), normalized unique `doi`, `url`, `keywords[]`, `status` (default `DRAFT`), `submissionRevision` (default `0`), `submittedAt`, `verifiedAt`, `submittedById`, `createdAt`, `updatedAt`.
- **`PublicationAuthor`**: `id`, `publicationId`, nullable `staffId` (internal author), `name`, optional `affiliation` (external author), `position` (`1..N`), `isCorresponding`. Unique constraints on `(publication_id, position)` and `(publication_id, staff_id)`.
- **`PublicationReview`**: `id`, `publicationId`, `reviewerId`, `submissionRevision`, `decision` (`VERIFIED` | `REJECTED`), optional `notes`, required `reason` when `REJECTED`, `reviewedAt`. Unique constraint on `(publication_id, submission_revision)`.

---

## 3. Publication type definitions

Centralized in [publication.constants.ts](../apps/api/src/modules/publications/publication.constants.ts) and mirrored in [constants.ts](../apps/web/src/features/publications/constants.ts):

| Enum value | Display label | Venue field label |
| --- | --- | --- |
| `JOURNAL_ARTICLE` | Journal article | Journal name |
| `CONFERENCE_PAPER` | Conference paper | Conference or proceedings name |
| `BOOK` | Book | Publisher |
| `BOOK_CHAPTER` | Book chapter | Book title or publication venue |
| `OTHER` | Other | Publication venue |

---

## 4. Publication metadata requirements

- **Title**: 5–500 characters, trimmed, Unicode supported, never silently truncated.
- **Abstract**: Plain text only (no HTML), max 10,000 characters; at least 50 trimmed characters required on submission.
- **Publication year**: Integer `1900`..current UTC year (no future years).
- **Venue**: Max 300 characters; required (≥ 2 chars) on submission.
- **DOI**: Optional, normalized (`10.xxxx/...`), max 255 characters.
- **External publication URL**: Optional, HTTPS only, max 1,000 characters, no embedded credentials; never fetched by Express (zero SSRF).
- **Author-provided keywords**: Optional, max 10 keywords × 100 characters, trimmed and deduplicated case-insensitively.

---

## 5. Draft validation

Saving a `DRAFT` requires only a valid `title` (5–500 chars) and `publicationType`. `abstract`, `publicationYear`, `venue`, `doi`, `publicationUrl`, and `keywords` may remain omitted (`null` / `[]`) without placeholder values. PostgreSQL enforces `publications_year_check`, `publications_venue_required_non_draft_check`, and `publications_abstract_required_non_draft_check` so incomplete fields are allowed strictly while `status = 'DRAFT'`.

---

## 6. Submission validation

`POST /api/v1/publications/me/:id/submit` validates the **persisted** database record inside a `FOR UPDATE` transaction (`validatePersistedPublicationForSubmission()`):

- Valid `title` (5–500 chars), `abstract` (≥ 50 chars), `year` (`1900`..current UTC year), `venue` (≥ 2 chars).
- At least one author, with the submitting staff member included as an internal author (`400 SUBMITTER_AUTHOR_REQUIRED` otherwise).
- Unique normalized DOI across all publications (`409 PUBLICATION_DOI_EXISTS`).

---

## 7. Internal authorship

Internal authors link directly to `AcademicStaff` (`staff_id` FK). The authenticated lookup `GET /api/v1/publications/authors/options` returns only active `STAFF` records with minimal attribution fields (`academicStaffId`, `displayName`, `academicRank`, `departmentName`, `departmentCode`)—never institutional emails, private biographies, or `ADMIN` accounts without staff profiles. Duplicate internal authors on the same publication are rejected.

---

## 8. External authorship

External co-authors are stored as `PublicationAuthor` rows with `staffId = null`, required `name` (2–150 chars), and optional `affiliation` (≤ 200 chars). External authors never require ASPRAS user accounts or email addresses.

---

## 9. Author ordering

Authors are stored with contiguous `1..N` positions (`UNIQUE (publication_id, position)`). The frontend editor provides keyboard-accessible **Move up** / **Move down** buttons, and backend updates replace author rows atomically inside a Prisma transaction.

---

## 10. Submission ownership

`submittedById` is always derived from `req.auth.user.id` (client-supplied `submittedById` or `status` is rejected with `400 VALIDATION_ERROR`). For the MVP, the submitter must remain listed among the internal authors (in any position, not necessarily first author).

---

## 11. Co-author permissions

- **Submitter**: Can view, edit (`DRAFT`/`REJECTED`), delete (`DRAFT`), submit/resubmit, and inspect review history/rejection reasons.
- **Internal co-author**: Can view non-draft publications (`PENDING`, `VERIFIED`, `REJECTED`) in read-only mode (`relationship = CO_AUTHOR`), cannot edit, submit, or delete, cannot inspect submitter review feedback, and **cannot access private drafts** (`404 PUBLICATION_NOT_FOUND`).

---

## 12. DOI normalization

`validateAndNormalizeDoi()` strips `https://doi.org/`, `http://dx.doi.org/`, and `doi:` prefixes, lowercases, and validates conservative `^10\.\d{4,9}\/\S+$` syntax. DOIs remain optional and are not externally queried (no Crossref integration).

---

## 13. Duplicate prevention

- **Confirmed DOI conflict**: Enforced at PostgreSQL level via `publications_doi_normalized_key` (`UNIQUE (LOWER(doi)) WHERE doi IS NOT NULL`), mapping `P2002` to `409 PUBLICATION_DOI_EXISTS`.
- **Non-DOI potential duplicates**: `POST /api/v1/publications/me/duplicate-check` and `GET /api/v1/publications/admin/:id` compare normalized title (`NFKC`, lowercased, punctuation-folded) + `publicationYear` without auto-merging.
- **Privacy protection**: Staff duplicate checks never reveal another staff member's private draft or rejected submission metadata (DOI conflicts with another user's private record return redacted metadata).

---

## 14. Publication lifecycle

Valid backend-enforced transitions:

- Create → `DRAFT` (`submissionRevision = 0`)
- `DRAFT` → `PENDING` (`POST /me/:id/submit`, `submissionRevision = 1`, sets `submittedAt`)
- `PENDING` → `VERIFIED` (`POST /admin/:id/verify`, sets `verifiedAt`, appends `PublicationReview`)
- `PENDING` → `REJECTED` (`POST /admin/:id/reject`, appends `PublicationReview` with required `reason`)
- `REJECTED` → `PENDING` (`POST /me/:id/submit`, increments `submissionRevision`, updates `submittedAt`, preserves all prior reviews)

Editing a `REJECTED` publication retains `status = REJECTED` and its historical rejection record until resubmission.

---

## 15. Draft deletion policy

`DELETE /api/v1/publications/me/:id` removes only owned `DRAFT` publications (`409 PUBLICATION_NOT_DELETABLE` for `PENDING`/`VERIFIED`/`REJECTED`; `403 PUBLICATION_ACCESS_DENIED` for non-submitters). Cascade delete removes only draft-owned `PublicationAuthor` rows, never `AcademicStaff` or `ResearchArea` rows.

---

## 16. Pending publication restrictions

`PENDING` publications are locked against edits (`409 PUBLICATION_NOT_EDITABLE`) and deletions (`409 PUBLICATION_NOT_DELETABLE`), excluded from public discovery, official verified analytics, and intelligence inputs.

---

## 17. Verified publication restrictions

`VERIFIED` publications are read-only through ordinary staff and administrator endpoints so the verification decision remains tied to the reviewed metadata. Post-verification amendments requiring re-verification are deferred to a future release.

---

## 18. Administrator verification

`POST /api/v1/publications/admin/:id/verify` (`ADMIN` only) validates `expectedRevision`, optional `notes` (≤ 1,000 chars), creates an immutable `PublicationReview` (`VERIFIED`), sets `status = VERIFIED` and `verifiedAt = now` atomically. No embeddings or ML classifications are triggered in Phase 09.

---

## 19. Administrator rejection

`POST /api/v1/publications/admin/:id/reject` (`ADMIN` only) requires `expectedRevision` and `reason` (10–2,000 chars), appends a `PublicationReview` (`REJECTED`), and sets `status = REJECTED` atomically without deleting metadata.

---

## 20. Correction and resubmission

Submitting staff view the latest rejection reason prominently on `/dashboard/publications/[id]/edit`, edit metadata/authors on the **same publication ID** (never creating duplicates), and resubmit via `POST /api/v1/publications/me/:id/submit`, incrementing `submissionRevision` while preserving all historical reviews.

---

## 21. Review history

`PublicationReview` records are append-only through ordinary workflows and displayed chronologically (`submissionRevision`, `decision`, `reviewedAt`, reviewer display name, `reason`/`notes`). Note: Review history preserves decisions and revision numbers, not full historical metadata snapshots of each prior revision.

---

## 22. Submission revision tracking

`Publication.submissionRevision` starts at `0` for drafts and increments by `1` on every submit/resubmit. Every `PublicationReview` records the `submissionRevision` it evaluated.

---

## 23. Concurrent review protection

Protected by three layers:

1. **Row lock**: `SELECT ... FROM publications WHERE id = $id FOR UPDATE` serializes concurrent submit/verify/reject operations.
2. **Optimistic revision check**: `expectedRevision` must match `current.submission_revision` (`409 PUBLICATION_REVISION_CONFLICT` on stale screens).
3. **Database constraint**: `UNIQUE (publication_id, submission_revision)` on `publication_reviews` guarantees at most one administrative decision per submission cycle even under race conditions.

---

## 24. Authorization and resource ownership

- `/api/v1/publications/me*` and `/api/v1/publications/authors/options`: `authenticate` + `authorize(Role.STAFF)` + CSRF on mutations; `ADMIN` receives `403`.
- `/api/v1/publications/admin*`: `authenticate` + `authorize(Role.ADMIN)` + CSRF on mutations; `STAFF` receives `403`.
- Unauthenticated requests receive `401`.

---

## 25. API endpoints

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/publications/me/summary` | `STAFF` | Staff publication management counts |
| `GET` | `/api/v1/publications/me` | `STAFF` | Paginated own + authorized co-authored list |
| `GET` | `/api/v1/publications/me/:id` | `STAFF` | Authorized publication details |
| `POST` | `/api/v1/publications/me` | `STAFF` + CSRF | Create `DRAFT` (`201`) |
| `PATCH` | `/api/v1/publications/me/:id` | `STAFF` + CSRF | Update owned `DRAFT` or `REJECTED` |
| `DELETE` | `/api/v1/publications/me/:id` | `STAFF` + CSRF | Delete owned `DRAFT` (`204`) |
| `POST` | `/api/v1/publications/me/:id/submit` | `STAFF` + CSRF | Submit or resubmit (`PENDING`) |
| `POST` | `/api/v1/publications/me/duplicate-check` | `STAFF` + CSRF | Privacy-safe duplicate advisory check |
| `GET` | `/api/v1/publications/authors/options` | `STAFF` | Active internal staff lookup for authorship |
| `GET` | `/api/v1/publications/admin/summary` | `ADMIN` | Submitted review counts (excludes drafts) |
| `GET` | `/api/v1/publications/admin` | `ADMIN` | Paginated review queue (default `PENDING`, oldest first; dept/faculty filters use submitter's unit) |
| `GET` | `/api/v1/publications/admin/:id` | `ADMIN` | Full review details + duplicate indicators |
| `POST` | `/api/v1/publications/admin/:id/verify` | `ADMIN` + CSRF | Verify pending submission (`expectedRevision`, `notes?`) |
| `POST` | `/api/v1/publications/admin/:id/reject` | `ADMIN` + CSRF | Reject pending submission (`expectedRevision`, `reason`) |

---

## 26. Request and response examples

### `POST /api/v1/publications/me`

```json
{
  "title": "Dependable Distributed Indexing for Campus Research Catalogs",
  "publicationType": "JOURNAL_ARTICLE",
  "abstract": "Investigates dependable distributed indexing pipelines for university research repositories.",
  "publicationYear": 2025,
  "venue": "Journal of Reliable Academic Systems",
  "doi": "https://doi.org/10.5555/aspras.2025.001",
  "publicationUrl": "https://example.edu/papers/aspras-001",
  "keywords": ["Indexing", "Distributed Systems"],
  "authors": [
    { "kind": "INTERNAL", "academicStaffId": "40000000-0000-4000-8000-000000000010", "isCorresponding": true },
    { "kind": "EXTERNAL", "displayName": "Dr. Claire Moreau", "affiliation": "Harborview Institute", "isCorresponding": false }
  ]
}
```

### `POST /api/v1/publications/admin/:id/reject`

```json
{
  "expectedRevision": 1,
  "reason": "Please provide the complete conference proceedings name and verify the author order."
}
```

---

## 27. Frontend component organization

- **Service**: [apps/web/src/services/publication.service.ts](../apps/web/src/services/publication.service.ts)
- **Feature (`apps/web/src/features/publications/`)**: `constants.ts`, `types.ts`, `schemas.ts`, `query-keys.ts`, `hooks/use-publications.ts`, and components `publication-status-badge.tsx`, `publication-rejection-alert.tsx`, `publication-review-history.tsx`, `publication-details.tsx`, `publication-authors-editor.tsx`, `publication-form.tsx`, `staff-publication-management.tsx`, `create-publication-view.tsx`, `edit-publication-view.tsx`, `admin-publication-management.tsx`, `admin-publication-review.tsx`.
- **Routes**: `/dashboard/publications`, `/dashboard/publications/new`, `/dashboard/publications/[id]/edit`, `/admin/publications`, `/admin/publications/[id]`.

---

## 28. Query invalidation

Centralized keys in [query-keys.ts](../apps/web/src/features/publications/query-keys.ts) (`publicationKeys.me.*`, `publicationKeys.authors.options`, `publicationKeys.admin.*`). Staff mutations update detail caches and invalidate list/summary queries (and admin queries on submit); admin verify/reject mutations update detail caches and invalidate admin lists and summaries. Logout clears all caches via `useLogout()`.

---

## 29. Verified-publication eligibility

Implemented in [publication-eligibility.ts](../apps/api/src/modules/publications/publication-eligibility.ts): only `status === "VERIFIED"` (`VERIFIED_PUBLICATION_WHERE`) is eligible for public discovery, official analytics, and publication-derived intelligence. `DRAFT`, `PENDING`, and `REJECTED` remain excluded.

---

## 30. Institutional publication counting rules

- **Institutional totals**: Count unique `Publication.id` rows (`WHERE status = 'VERIFIED'`), never `PublicationAuthor` rows (`countUniqueEligiblePublications`).
- **Individual staff output**: Count unique verified publications where the staff member appears in `publication_authors.staff_id`, not solely `submitted_by_id`.
- **Departmental participation**: Multi-department publications contribute to each participating department's count; overlapping departmental counts are never summed to represent the unique institutional total.

---

## 31. Historical authorship preservation

Deactivating a staff account (`User.status = INACTIVE`), making a staff profile private (`isProfilePublic = false`), or reassigning a staff member's department never deletes `Publication` or `PublicationAuthor` rows. Note: Because `PublicationAuthor` does not store publication-time departmental snapshots in the MVP, current departmental relationships cannot reconstruct historical department transfers for past publications.

---

## 32. Privacy boundaries

- Private drafts are visible only to their submitting owner.
- Co-authors never see submitter rejection reasons or draft records.
- Duplicate warnings never disclose metadata of another staff member's private draft or rejected submission.
- Internal author lookup exposes only minimal attribution identity, never login emails or private profile details.

---

## 33. Testing instructions

```bash
pnpm --filter @aspras/api test      # Runs publications.test.ts (unit, Journeys A–F, concurrency, CSRF, authz)
TEST_DATABASE_URL="postgresql://aspras:aspras_local@127.0.0.1:5432/aspras_test" pnpm --filter @aspras/api test:db
pnpm --filter @aspras/web test
pnpm typecheck && pnpm lint && pnpm build
```

---

## 34. Known limitations

- No post-verification amendment/re-verification workflow in MVP.
- No pending submission withdrawal or email notifications on review decisions.
- No publication-time historical department snapshot on `PublicationAuthor`.
- Review history records decisions and submission revisions rather than full historical copies of every metadata field.
- Admin faculty/department filters currently filter by the **submitting** staff member's faculty/department (not every participating co-author's department).

---

## 35. Phase 10 & Phase 12 public discovery integration

Phase 10 ([public-homepage.md](public-homepage.md)) already consumes `VERIFIED_PUBLICATION_WHERE` and public authorship privacy projection (`publicProfileId` gated by `isStaffPubliclyDiscoverable`) on `GET /api/v1/public/home` and `PublicationCard`. Phase 12 public publication directory endpoints will reuse the same rules across `/publications` and `/publications/[id]`.

---

## 36. Phase 13–16 intelligence integration

Phases 13–16 will consume `VERIFIED` publications (`title`, `abstract`, `keywords`, confirmed `PublicationResearchArea`, and internal `PublicationAuthor` links) as inputs to classification, `ResearchEmbedding` generation, semantic search, and collaborator recommendations. No ML models or embeddings are loaded or generated in Phase 09.

---

## 37. Phase 17 analytics integration

Phase 17 institutional and personal analytics must reuse `VERIFIED_PUBLICATION_WHERE` and the deduplicated institutional vs. individual authorship counting rules in [publication-eligibility.ts](../apps/api/src/modules/publications/publication-eligibility.ts).
