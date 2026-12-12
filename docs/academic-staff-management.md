# ASPRAS academic staff management

This document describes the Phase 07 administrator-controlled academic staff management module across Express (`apps/api`), PostgreSQL/Prisma, and Next.js (`apps/web`).

---

## 1. Module overview

Phase 07 introduces official institutional academic staff provisioning and lifecycle management for university administrators across the three existing administrator routes:

- `/admin/staff` — Server-paginated administrative staff directory with summary metrics, search, filters, and quick lifecycle actions.
- `/admin/staff/new` — Dedicated academic staff creation form with active faculty/department selection and optional immediate activation invitation.
- `/admin/staff/[id]` — Staff details view with official information editing (via dialog), invitation delivery status & resend control, and account deactivation/reactivation controls.

All 26 approved MVP routes remain unchanged; no separate edit route or permanent delete route is introduced.

---

## 2. Administrator-controlled official academic information

Administrators are authoritative for official institutional employment and identity fields:

- Institutional staff identifier (`staffCode`, e.g., `STAFF-001`, `UNI-2026-001`, `AC-1045`)
- Institutional login email (`User.email`, subject to the email-correction policy in Section 12)
- Official name components (`academicTitle`, `firstName`, `middleName`, `lastName`)
- Official academic department (`departmentId`; faculty is derived from `Department.faculty`)
- Official academic rank (`academicRank`)
- Account lifecycle status (`INVITED`, `ACTIVE`, `INACTIVE` via dedicated lifecycle endpoints)

Strict Zod schemas (`createStaffSchema`, `updateStaffSchema` with `.strict()`) reject `role`, `password`, `passwordHash`, `status`, and Phase 08 profile fields.

---

## 3. Academic staff-controlled profile information (Phase 08)

Phase 08 will enable staff members to self-manage professional profile fields without touching administrator-owned official records:

- Biography (`biography`)
- Profile photograph (`photoUrl`)
- Academic qualifications (`Qualification` records)
- Research interests (`StaffResearchInterest` records)
- ORCID identifier (`orcid`) and Google Scholar URL (`scholarUrl`)
- Public profile and contact visibility (`isProfilePublic`, `publicEmail`)

Phase 07 preserves all existing Phase 08 columns untouched during administrator creation and updates.

---

## 4. User and AcademicStaff relationship

Every academic staff member consists of two linked records in a strict `1:1` relationship (`academic_staff.user_id` unique FK → `users.id`):

- **`User`**: Authentication identity (`email`), `role = STAFF`, `status` (`INVITED` | `ACTIVE` | `INACTIVE`), nullable `passwordHash`, `emailVerifiedAt`, `lastLoginAt`, and invitation delivery metadata (`invitationStatus`, `lastInvitedAt`, `lastInvitationAcceptedAt`).
- **`AcademicStaff`**: Official institutional profile (`staffCode`, name parts, `departmentId`, `academicRank`, plus Phase 08 profile fields).

Administrator accounts (`role = ADMIN`) do not require `AcademicStaff` records, cannot be created through `/api/v1/staff`, and cannot be mutated or deactivated via staff management endpoints.

---

## 5. Staff identifier rules

- Entered explicitly by the administrator (never auto-generated from sequential row counts).
- Trimmed of leading/trailing whitespace while preserving meaningful casing/formatting (2–50 characters).
- Enforced case-insensitively unique at the PostgreSQL level via `academic_staff_staff_code_upper_key` (`UNIQUE (UPPER(BTRIM("staff_code")))`) in migration [20260701000000_phase07_staff_management/migration.sql](../apps/api/prisma/migrations/20260701000000_phase07_staff_management/migration.sql).
- Duplicate collisions return `409 STAFF_ID_EXISTS`.

---

## 6. Academic title and rank configuration

Centralized in [apps/api/src/modules/staff/staff.constants.ts](../apps/api/src/modules/staff/staff.constants.ts) and mirrored in [apps/web/src/features/staff/constants.ts](../apps/web/src/features/staff/constants.ts):

- **Academic titles (optional)**: `Mr.`, `Ms.`, `Mrs.`, `Dr.`, `Prof.`
- **Academic ranks (required)**: `Graduate Assistant`, `Assistant Lecturer`, `Lecturer II`, `Lecturer I`, `Senior Lecturer`, `Associate Professor`, `Professor`

Academic title and rank are independent concepts (e.g., Title `Dr.`, Rank `Senior Lecturer`). Ranks are stored as validated allowlist strings so institutions can customize the list later without breaking schema enums.

---

## 7. Faculty and department assignment

- `AcademicStaff` stores `departmentId` only; faculty affiliation is derived from `Department.faculty` (no duplicate `facultyId` column).
- Every staff creation, department reassignment, and account reactivation calls `assertActiveDepartmentLocked(tx, departmentId)` from Phase 06 ([department.repository.ts](../apps/api/src/modules/departments/department.repository.ts)).
- The assigned department must exist, have `isActive = true`, and belong to a faculty with `isActive = true`; otherwise the API rejects with `409 DEPARTMENT_NOT_ELIGIBLE` (or `409 STAFF_REACTIVATION_BLOCKED` on reactivation).
- In the UI, the faculty dropdown filters the active department dropdown; archived departments are excluded from new assignments.

---

## 8. Account creation transaction

`POST /api/v1/staff` executes inside a single Prisma `$transaction`:

1. Locks and verifies the target department and parent faculty via `assertActiveDepartmentLocked`.
2. Creates the `User` row (`role: STAFF`, `status: INVITED`, `passwordHash: null`, `invitationStatus: NOT_SENT`).
3. Creates the linked `AcademicStaff` row inside the same transaction.
4. Commits atomically before any external email call begins (no orphaned `User` or `AcademicStaff` rows, and no open DB transaction while waiting on network I/O).

---

## 9. Invitation delivery behavior

Reuses the Phase 05 `InvitationService` (`48`-hour single-use `ACCOUNT_ACTIVATION` token stored only as SHA-256 hash in `account_tokens`, sent via the configured `EmailProvider`).

- `sendInvitation: true` (default): After account creation commits, the service dispatches the invitation email and records `invitationStatus: ACCEPTED`, `lastInvitedAt`, and `lastInvitationAcceptedAt` on `User`.
- `sendInvitation: false`: Account remains `INVITED` with `invitationStatus: NOT_SENT`; the administrator can send the invitation later from `/admin/staff` or `/admin/staff/[id]`.
- Raw activation tokens and links are never included in administrator API responses.

---

## 10. Invitation failure handling

Account creation and email delivery are treated as separate outcomes:

- If account creation succeeds (`201 Created`) but the email provider rejects or fails, the staff record and `INVITED` user account are **preserved** (never rolled back or duplicated).
- `User.invitationStatus` is updated to `FAILED` with `lastInvitedAt` recorded, and the response returns:
  ```json
  {
    "success": true,
    "data": {
      "staff": { "id": "...", "status": "INVITED", "invitationStatus": "FAILED" },
      "invitation": {
        "status": "FAILED",
        "attemptedAt": "2026-12-11T23:00:00.000Z",
        "message": "The staff account was created, but the activation invitation email could not be delivered. You can resend the invitation from the staff details page."
      }
    }
  }
  ```
- Raw email provider errors, credentials, and activation links are never leaked to the client.

---

## 11. Invitation resend policy

`POST /api/v1/staff/:id/invite`:

- Allowed **only** when `User.status === "INVITED"`. `ACTIVE` and `INACTIVE` accounts fail with `409 STAFF_INVITATION_NOT_ALLOWED`.
- Enforces a backend **60-second cooldown** (`INVITATION_RESEND_COOLDOWN_MS = 60_000`) atomically via `SELECT ... FOR UPDATE` on `users` inside `claimInvitationSend()` before calling `InvitationService`. Rapid or concurrent requests within the cooldown return `429 INVITATION_RATE_LIMITED` without issuing duplicate emails.
- Issuing a new activation token invalidates all previously unused `ACCOUNT_ACTIVATION` tokens for that user.

---

## 12. Institutional email correction policy

- **Unactivated accounts** (`emailVerifiedAt === null && passwordHash === null && status !== "ACTIVE"`): Administrators may correct typographical mistakes in `User.email` via `PATCH /api/v1/staff/:id`. Changing the email atomically consumes all outstanding `ACCOUNT_ACTIVATION` tokens and resets `invitationStatus` to `NOT_SENT` (clearing `lastInvitedAt` / `lastInvitationAcceptedAt`) so a fresh invitation can be sent to the corrected address immediately.
- **Activated accounts** (`ACTIVE` or previously activated `INACTIVE` with `emailVerifiedAt !== null && passwordHash !== null`): Email changes are rejected with `409 STAFF_EMAIL_CHANGE_RESTRICTED` because institutional login identity has already been verified.

---

## 13. Official information editing

`PATCH /api/v1/staff/:id` updates only administrator-controlled fields (`academicTitle`, `firstName`, `middleName`, `lastName`, `staffCode`, `academicRank`, `departmentId`, and conditionally `email`).

- Excludes the target record from uniqueness checks.
- Preserves all Phase 08 self-managed profile fields, qualifications, research interests, and publication relationships.
- Rejects empty payloads (`400 VALIDATION_ERROR`) and unknown fields (`.strict()`).

---

## 14. Department reassignment

- When `departmentId` changes on `PATCH /api/v1/staff/:id`, the repository locks and verifies the target department via `assertActiveDepartmentLocked`, rejecting archived departments or departments under archived faculties with `409 DEPARTMENT_NOT_ELIGIBLE`.
- Existing publications, authorship links, qualifications, and user identity remain intact.

---

## 15. Account deactivation

`POST /api/v1/staff/:id/deactivate`:

- Transitions `ACTIVE` or `INVITED` staff accounts to `INACTIVE` (`409 STAFF_ACCOUNT_STATE_CONFLICT` if already `INACTIVE`).
- Never deletes the `User` or `AcademicStaff` record.
- Never removes publications, authorship records, qualifications, or historical departmental attribution.
- Immediately prevents future sign-in and prevents activation or password reset of the deactivated account.

---

## 16. Session revocation

Inside the same database transaction as deactivation (`deactivateStaff`):

- Sets `sessions.revoked_at = now` on all active (`revoked_at IS NULL`) `Session` rows for the user.
- Sets `account_tokens.consumed_at = now` on all unused (`consumed_at IS NULL`) `AccountToken` rows (`ACCOUNT_ACTIVATION` and `PASSWORD_RESET`) for the user.

Existing browser sessions immediately receive `401` on their next authenticated request.

---

## 17. Account reactivation

`POST /api/v1/staff/:id/reactivate`:

- Allowed only for `INACTIVE` staff accounts (`409 STAFF_ACCOUNT_STATE_CONFLICT` otherwise).
- Locks and verifies the staff member's assigned department and parent faculty via `assertActiveDepartmentLocked`. If either is archived, rejects with `409 STAFF_REACTIVATION_BLOCKED` so administrators must first restore the department/faculty or reassign the staff member to an active department.
- Restores the deterministic prior lifecycle state:
  - **`ACTIVE`** if the account was previously activated (`emailVerifiedAt !== null && passwordHash !== null`).
  - **`INVITED`** if the account was deactivated before activation (`emailVerifiedAt === null || passwordHash === null`), allowing a fresh invitation to be sent.

---

## 18. Account lifecycle transitions

| Current status | Permitted admin/auth transitions | Notes |
| --- | --- | --- |
| `INVITED` | `INVITED → ACTIVE` (staff completes `/activate-account`) | Single-use activation token; never set directly by admin |
| `INVITED` | `INVITED → INACTIVE` (`POST /api/v1/staff/:id/deactivate`) | Consumes unused tokens; email remains editable before activation |
| `ACTIVE` | `ACTIVE → INACTIVE` (`POST /api/v1/staff/:id/deactivate`) | Revokes all active sessions & unused tokens; preserves research history |
| `INACTIVE` | `INACTIVE → ACTIVE` (`POST /api/v1/staff/:id/reactivate`) | Only if previously activated AND department + faculty are active |
| `INACTIVE` | `INACTIVE → INVITED` (`POST /api/v1/staff/:id/reactivate`) | Only if never activated AND department + faculty are active |

---

## 19. Historical academic data preservation

- Physical deletion of staff accounts is not supported in ASPRAS.
- Deactivating an academic staff member preserves their `AcademicStaff` profile, `Qualification` rows, `Publication` submissions, `PublicationAuthor` authorship links, and `StaffResearchInterest` rows.
- `INACTIVE` staff members do **not** block archiving their department (Phase 06 rule: only `ACTIVE` and `INVITED` staff block department archival), and archiving a department preserves historical staff links.

---

## 20. API endpoints

All endpoints live under `/api/v1/staff` ([staff.routes.ts](../apps/api/src/modules/staff/staff.routes.ts)):

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/staff/summary` | Administrative staff counts (`totalStaff`, `activeAccounts`, `invitedAccounts`, `inactiveAccounts`) |
| `GET` | `/api/v1/staff` | Paginated directory (`page`, `limit`, `search`, `facultyId`, `departmentId`, `academicRank`, `status`, `sortBy`, `sortOrder`) |
| `GET` | `/api/v1/staff/:id` | Detailed staff record including timestamps and computed `eligibility` flags |
| `POST` | `/api/v1/staff` | Create staff `User` + `AcademicStaff` (`201`) and optionally send activation invitation |
| `PATCH` | `/api/v1/staff/:id` | Update administrator-controlled official fields |
| `POST` | `/api/v1/staff/:id/invite` | Send or resend activation invitation (`INVITED` only, 60s backend cooldown) |
| `POST` | `/api/v1/staff/:id/deactivate` | Deactivate staff account and revoke all sessions + unused tokens |
| `POST` | `/api/v1/staff/:id/reactivate` | Reactivate `INACTIVE` staff account (requires active department & faculty) |

---

## 21. Request and response DTOs

### Create request (`POST /api/v1/staff`)

```json
{
  "academicTitle": "Dr.",
  "firstName": "Amina",
  "middleName": "K.",
  "lastName": "Bello",
  "email": "amina.bello@example.edu",
  "staffCode": "STAFF-101",
  "departmentId": "20000000-0000-4000-8000-000000000001",
  "academicRank": "Senior Lecturer",
  "sendInvitation": true
}
```

### Detail DTO (`GET /api/v1/staff/:id`)

```json
{
  "success": true,
  "data": {
    "id": "30000000-0000-4000-8000-000000000001",
    "userId": "40000000-0000-4000-8000-000000000001",
    "staffCode": "STAFF-101",
    "academicTitle": "Dr.",
    "firstName": "Amina",
    "middleName": "K.",
    "lastName": "Bello",
    "displayName": "Dr. Amina K. Bello",
    "email": "amina.bello@example.edu",
    "academicRank": "Senior Lecturer",
    "department": {
      "id": "20000000-0000-4000-8000-000000000001",
      "name": "Software Engineering",
      "code": "SWE",
      "status": "active"
    },
    "faculty": {
      "id": "10000000-0000-4000-8000-000000000001",
      "name": "Faculty of Computing",
      "code": "FC",
      "status": "active"
    },
    "status": "INVITED",
    "invitationStatus": "ACCEPTED",
    "avatarUrl": null,
    "eligibility": {
      "canEditEmail": true,
      "canResendInvitation": true,
      "canDeactivate": true,
      "canReactivate": false,
      "reactivationBlockedReason": null,
      "previouslyActivated": false
    },
    "emailVerifiedAt": null,
    "lastLoginAt": null,
    "lastInvitedAt": "2026-12-11T23:00:00.000Z",
    "lastInvitationAcceptedAt": "2026-12-11T23:00:00.000Z",
    "createdAt": "2026-12-11T23:00:00.000Z",
    "updatedAt": "2026-12-11T23:00:00.000Z"
  }
}
```

Sensitive fields (`passwordHash`, raw tokens, token hashes, session records) are never serialized.

---

## 22. Authorization and CSRF requirements

- Every `/api/v1/staff*` route mounts `authenticate` (`401` if unauthenticated or inactive) followed by `authorize(Role.ADMIN)` (`403 ACCESS_DENIED` for `STAFF`).
- All `POST` and `PATCH` routes inherit the Phase 05 CSRF middleware (`Origin`/`Referer`/`Sec-Fetch-Site`, `application/json`, and `X-CSRF-Token` matching `aspras_csrf`).
- Frontend routes `/admin/staff`, `/admin/staff/new`, and `/admin/staff/[id]` are protected by Next.js middleware (`apps/web/src/middleware.ts`) and `(admin)/admin/layout.tsx` (`requireServerRole("ADMIN")`).

---

## 23. Frontend component organization

- **API service**: [apps/web/src/services/staff.service.ts](../apps/web/src/services/staff.service.ts)
- **Feature directory**: `apps/web/src/features/staff/`
  - `constants.ts`, `types.ts`, `schemas.ts`, `query-keys.ts`
  - `hooks/use-staff-summary.ts`, `hooks/use-staff.ts`
  - `components/staff-summary.tsx`, `components/staff-form.tsx`, `components/staff-edit-dialog.tsx`, `components/staff-table.tsx`, `components/admin-staff-management.tsx`, `components/create-staff-view.tsx`, `components/staff-details.tsx`
- **App Router pages**:
  - [apps/web/src/app/(admin)/admin/staff/page.tsx](../apps/web/src/app/(admin)/admin/staff/page.tsx)
  - [apps/web/src/app/(admin)/admin/staff/new/page.tsx](../apps/web/src/app/(admin)/admin/staff/new/page.tsx)
  - [apps/web/src/app/(admin)/admin/staff/[id]/page.tsx](../apps/web/src/app/(admin)/admin/staff/[id]/page.tsx)

---

## 24. Query caching and cross-invalidation

Centralized query keys live in [apps/web/src/features/staff/query-keys.ts](../apps/web/src/features/staff/query-keys.ts) (`staffKeys.all`, `staffKeys.summary()`, `staffKeys.list(params)`, `staffKeys.detail(id)`).

All staff mutations (`create`, `update`, `sendInvitation`, `deactivate`, `reactivate`) invalidate:

1. `staffKeys.all` (summary cards, directory tables, and staff details).
2. `organizationKeys.departments()` and `organizationKeys.summary()` so department staff counts and archival eligibility on `/admin/departments` stay synchronized immediately.

---

## 25. Concurrency strategy

[apps/api/src/modules/staff/staff.repository.ts](../apps/api/src/modules/staff/staff.repository.ts) protects multi-record invariants using PostgreSQL row locks (`SELECT ... FOR UPDATE`) inside Prisma transactions alongside database unique indexes:

- **Duplicate email / staff identifier races**: Enforced by `users_email_lower_key` and `academic_staff_staff_code_upper_key` (`P2002` mapped explicitly to `409 EMAIL_EXISTS` or `409 STAFF_ID_EXISTS`).
- **Staff creation / reassignment / reactivation vs. department or faculty archival**: Serialized via `assertActiveDepartmentLocked(tx, departmentId)`, which locks the `departments` and parent `faculties` rows `FOR UPDATE` in the same order as `archiveDepartment` / `archiveFaculty`.
- **Concurrent invitation resends**: `claimInvitationSend()` locks the target `users` row `FOR UPDATE`, validates `status === "INVITED"` and the 60-second cooldown, and stamps `lastInvitedAt` before releasing the lock and dispatching email outside the transaction.
- **Concurrent official edits & lifecycle transitions**: `updateStaff`, `deactivateStaff`, and `reactivateStaff` lock `academic_staff` and `users` rows `FOR UPDATE`. Serialization conflicts (`P2034`) map to `409 ORGANIZATION_CONFLICT`.

---

## 26. Testing instructions

```bash
# Unit & HTTP API integration tests (Journeys A–F, authz, CSRF, cooldown, email failures, lifecycle)
pnpm --filter @aspras/api test

# Live PostgreSQL migration, unique index, and concurrency tests (requires isolated *_test database)
TEST_DATABASE_URL="postgresql://aspras:aspras@127.0.0.1:5432/aspras_test" pnpm --filter @aspras/api test:db

# Frontend navigation tests, workspace typecheck, lint, and production builds
pnpm --filter @aspras/web test
pnpm typecheck
pnpm lint
pnpm build
```

---

## 27. Known limitations

- **Institutional email domain allowlist**: Not enforced in the MVP (any valid email format is accepted; domain restrictions can be added via configuration if required by a specific university).
- **Departmental attribution**: Uses current `AcademicStaff.departmentId`; effective-dated historical department transfers are outside the MVP scope.
- **Bulk CSV onboarding**: Deferred outside the MVP; staff accounts are provisioned individually through `/admin/staff/new`.
- **Email delivery tracking**: `InvitationDeliveryStatus` records email-provider acceptance (`ACCEPTED`) or failure (`FAILED`), not SMTP inbox delivery receipts or bounce webhooks.

---

## 28. Phase 08 integration boundaries

Phase 08 ([academic-profile.md](academic-profile.md)) builds directly on Phase 07 without modifying official administrator-owned fields:

- Self-service staff profile endpoints (`/api/v1/staff/me*`) authorize `STAFF` users strictly against `req.auth.user.id` and reject official fields with `403 PROFILE_FIELD_NOT_EDITABLE`.
- Newly created staff profiles default to `isProfilePublic = false` and `publicEmail = false`.
- Public academic staff directory endpoints (Phase 11/12) will expose only `ACTIVE` staff accounts with `isProfilePublic = true` and respect `publicEmail` visibility.
