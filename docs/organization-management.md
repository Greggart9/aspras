# ASPRAS faculty and department management

This document describes the Phase 06 organizational management module governing faculties and academic departments across Express (`apps/api`), PostgreSQL/Prisma, and Next.js (`apps/web`).

---

## 1. Module overview and university hierarchy

ASPRAS serves a single university with the hierarchy:

```text
University → Faculties → Departments → Academic Staff
```

- A `Faculty` contains zero or more `Department` records.
- Every `Department` belongs to exactly one `Faculty` (`departments.faculty_id`).
- Every `AcademicStaff` record belongs to one `Department` (`academic_staff.department_id`); faculty affiliation is derived through `Department.faculty` rather than duplicated.
- Both entities are managed inside the single approved route `/admin/departments` using two tabs (`Departments` and `Faculties`), dialogs for create/edit, right-hand sheets for detail views, and confirmation dialogs for archive/restore. No additional MVP routes or sidebar items are introduced.

---

## 2. Data models, normalization, and uniqueness rules

Phase 06 reuses the Phase 04 `Faculty` and `Department` Prisma models (`isActive: Boolean` mapped to `"active" | "archived"` in API DTOs) and adds migration [20260601000000_phase06_organization_uniqueness/migration.sql](../apps/api/prisma/migrations/20260601000000_phase06_organization_uniqueness/migration.sql).

### Normalization rules ([normalization.ts](../apps/api/src/utils/normalization.ts))

- **Names**: Trimmed and internal repeated whitespace collapsed (`2–150` chars); meaningful capitalization preserved; never silently truncated.
- **Codes**: Trimmed and uppercased (`2–20` chars, regex `/^[A-Z0-9][A-Z0-9_-]*$/`, e.g., `FC`, `CSC`, `SWE`, `ENG-01`).
- **Descriptions**: Optional (`<= 500` chars), trimmed with empty strings stored as `null`.

### Database-enforced uniqueness

- `faculties_name_lower_key`: Case-insensitive unique faculty name across the university.
- `faculties_code_upper_key`: Case-insensitive unique faculty code across the university.
- `departments_code_upper_key`: Case-insensitive unique department code across the university.
- `departments_faculty_id_name_lower_key`: Case-insensitive unique department name **within its parent faculty** (different faculties may have departments with the same name).

---

## 3. Business rules and lifecycle transitions

Permanent physical deletion is **not** exposed. Lifecycle transitions use dedicated `archive` and `restore` endpoints (`PATCH` updates only descriptive fields and permitted reassignment).

### Faculty lifecycle

- **Create**: Creates an `active` faculty; rejects duplicate normalized code (`409 FACULTY_CODE_EXISTS`) or name (`409 FACULTY_NAME_EXISTS`).
- **Edit**: Updates `name`, `code`, and/or `description`; excludes self from uniqueness checks; preserves all department FKs.
- **Archive (`POST /api/v1/faculties/:id/archive`)**: Acquires a row-level lock (`SELECT ... FOR UPDATE`) on the faculty row and rejects archival with `409 FACULTY_HAS_ACTIVE_DEPARTMENTS` if any active department belongs to it. Never cascades archival to departments or staff.
- **Restore (`POST /api/v1/faculties/:id/restore`)**: Reactivates an archived faculty without automatically restoring previously archived departments.

### Department lifecycle

- **Create**: Locks the target faculty row (`FOR UPDATE`), verifies it exists (`404 FACULTY_NOT_FOUND`) and is active (`409 FACULTY_ARCHIVED`), and creates an `active` department.
- **Edit & faculty reassignment**: Updates `name`, `code`, `description`, and optionally `facultyId`. Reassigning `facultyId` is permitted **only** when `totalStaff === 0` and the target faculty is active; if any staff record (active, invited, or inactive historical) is linked to the department, reassignment returns `409 DEPARTMENT_REASSIGNMENT_BLOCKED` to protect institutional reporting.
- **Archive (`POST /api/v1/departments/:id/archive`)**: Locks the department row (`FOR UPDATE`) and counts `currentStaff` (`AcademicStaff` whose `User.status` is `ACTIVE` or `INVITED`). Rejects archival with `409 DEPARTMENT_HAS_CURRENT_STAFF` if `currentStaff > 0`. Historical `INACTIVE` staff links do **not** block archival and remain intact.
- **Restore (`POST /api/v1/departments/:id/restore`)**: Locks both department and parent faculty rows; rejects with `409 FACULTY_ARCHIVED` (`"Restore the parent faculty before restoring this department."`) if the parent faculty is archived. Never reactivates historical inactive staff accounts.

---

## 4. Concurrency protection and historical data retention

- **Concurrency**: [department.repository.ts](../apps/api/src/modules/departments/department.repository.ts) uses PostgreSQL row-level locks (`SELECT ... FOR UPDATE`) inside Prisma transactions on parent faculty and department rows so concurrent `archiveFaculty` + `createDepartment` / `restoreDepartment` / `reassign` operations serialize cleanly. Unique index collisions (`P2002`) and serialization conflicts (`P2034`) map to semantic `409` error codes.
- **Historical retention**: Archiving a faculty or department never deletes staff profiles, publication authorships, or research history. Archived records remain inspectable in `/admin/departments` and management filters, while active assignment selectors exclude them.

---

## 5. Administrator authorization

All 13 organizational endpoints require:

1. Valid `ACTIVE` session via `authenticate` (`401` otherwise).
2. `ADMIN` role via `authorize("ADMIN")` (`403 ACCESS_DENIED` for `STAFF`).
3. Phase 05 CSRF checks (`Origin`/`Referer`/`Sec-Fetch-Site`, `application/json`, and `X-CSRF-Token` matching `aspras_csrf`) on all `POST` and `PATCH` requests.

---

## 6. API endpoints and DTOs

### Endpoints

- `GET /api/v1/faculties` (`page`, `limit`, `search`, `status=all|active|archived`, `sortBy=name|code|createdAt|updatedAt`, `sortOrder=asc|desc`)
- `GET /api/v1/faculties/:id`
- `POST /api/v1/faculties`
- `PATCH /api/v1/faculties/:id`
- `POST /api/v1/faculties/:id/archive`
- `POST /api/v1/faculties/:id/restore`
- `GET /api/v1/departments/summary`
- `GET /api/v1/departments` (`page`, `limit`, `search`, `facultyId`, `status=all|active|archived`, `sortBy`, `sortOrder`)
- `GET /api/v1/departments/:id`
- `POST /api/v1/departments`
- `PATCH /api/v1/departments/:id`
- `POST /api/v1/departments/:id/archive`
- `POST /api/v1/departments/:id/restore`

### Example faculty DTO

```json
{
  "success": true,
  "data": {
    "id": "10000000-0000-4000-8000-000000000001",
    "name": "Faculty of Computing",
    "code": "FC",
    "description": "Computing disciplines.",
    "status": "active",
    "totalDepartments": 2,
    "activeDepartments": 2,
    "createdAt": "2026-12-11T22:00:00.000Z",
    "updatedAt": "2026-12-11T22:00:00.000Z"
  }
}
```

### Example department DTO

```json
{
  "success": true,
  "data": {
    "id": "20000000-0000-4000-8000-000000000001",
    "name": "Software Engineering",
    "code": "SWE",
    "description": null,
    "status": "active",
    "facultyId": "10000000-0000-4000-8000-000000000001",
    "faculty": {
      "id": "10000000-0000-4000-8000-000000000001",
      "name": "Faculty of Computing",
      "code": "FC",
      "status": "active"
    },
    "totalStaff": 2,
    "currentStaff": 1,
    "createdAt": "2026-12-11T22:00:00.000Z",
    "updatedAt": "2026-12-11T22:00:00.000Z"
  }
}
```

---

## 7. Frontend organization and TanStack Query caching

- **Services**: [faculty.service.ts](../apps/web/src/services/faculty.service.ts), [department.service.ts](../apps/web/src/services/department.service.ts)
- **Feature directory**: `apps/web/src/features/departments/` (`types.ts`, `schemas.ts`, `query-keys.ts`, `hooks/{use-organization-summary,use-faculties,use-departments}.ts`, `components/{organization-management,organization-summary,faculty-table,department-table,faculty-form,faculty-form-dialog,department-form,department-form-dialog,faculty-details,department-details}.tsx`)
- **Route**: [apps/web/src/app/(admin)/admin/departments/page.tsx](../apps/web/src/app/(admin)/admin/departments/page.tsx)
- **URL-synced tabs**: `/admin/departments` defaults to `Departments`; `/admin/departments?tab=faculties` selects `Faculties`.
- **Cache invalidation**: Mutations (`create`, `update`, `archive`, `restore`) invalidate `organizationKeys.faculties()`, `organizationKeys.departments()`, and `organizationKeys.summary()` so faculty renames, active dropdowns, department counts, and summary cards stay synchronized immediately.

---

## 8. Testing procedures, limitations, and Phase 07 integration

```bash
pnpm --filter @aspras/api test      # Runs organization.test.ts (authz, CSRF, business rules, concurrency logic)
pnpm --filter @aspras/api test:db   # Runs PostgreSQL unique index & row-lock concurrency tests (requires TEST_DATABASE_URL)
```

- **Known limitations**: Effective-dated historical organization restructuring and public directory filter endpoints are intentionally deferred to later phases. Faculty selector dropdowns fetch up to 100 records (`limit=100`), which covers single-university MVP scale.
- **Phase 07 integration**: Phase 07 academic staff creation, department reassignment, and account reactivation workflows call `assertActiveDepartmentLocked(tx, departmentId)` exported from [department.repository.ts](../apps/api/src/modules/departments/department.repository.ts) so staff can never be assigned to or reactivated inside an archived department or a department under an archived faculty. See [academic-staff-management.md](academic-staff-management.md).
