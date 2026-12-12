# ASPRAS database schema and data integrity

This document describes the PostgreSQL 16 + `pgvector` schema managed by Prisma ORM (`apps/api/prisma/schema.prisma`) and its version-controlled SQL migrations (`apps/api/prisma/migrations/`).

---

## 1. Database architecture

PostgreSQL is the single source of truth for ASPRAS. Only the Express backend (`apps/api`) connects to PostgreSQL via the shared Prisma singleton in [apps/api/src/config/database.ts](../apps/api/src/config/database.ts). Neither `apps/web` nor `apps/intelligence` accesses PostgreSQL directly.

Naming conventions:

- Physical PostgreSQL tables and columns: `snake_case`
- Prisma models and enums: `PascalCase`
- Prisma fields: `camelCase` mapped via `@map` / `@@map`
- Primary keys: UUID strings (`id`) or composite primary keys on junction tables (`publication_research_areas`, `staff_research_interests`)

---

## 2. PostgreSQL configuration

Local development uses [docker-compose.yml](../docker-compose.yml):

- **Image**: `pgvector/pgvector:pg16`
- **Persistent volume**: `postgres_data:/var/lib/postgresql/data`
- **Local-only binding**: `127.0.0.1:${POSTGRES_PORT:-5432}:5432` (never publicly exposed)
- **Credentials & DB name**: Configured via `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, default `aspras`)
- **Health check**: `pg_isready -U ${POSTGRES_USER:-aspras} -d ${POSTGRES_DB:-aspras}` every 5s (12 retries)
- **Restart policy**: `unless-stopped`

Start and inspect PostgreSQL locally:

```bash
pnpm db:up
docker compose ps
```

Stop without deleting volumes:

```bash
pnpm db:down
```

---

## 3. pgvector configuration

`CREATE EXTENSION IF NOT EXISTS vector;` is enabled in both:

- [database/init.sql](../database/init.sql) (mounted into `/docker-entrypoint-initdb.d/01-vector.sql:ro` for fresh container volumes)
- [apps/api/prisma/migrations/20260101000000_init/migration.sql](../apps/api/prisma/migrations/20260101000000_init/migration.sql) (ensures extension availability during migration-based initialization on any PostgreSQL instance)

No external vector database is used.

---

## 4. Entity inventory

The schema contains 15 domain entities (the 12 core Phase 04 entities plus 3 Phase 00–10 academic profiling entities: `CourseTaught`, `StaffExperience`, and `StaffAchievement`) and 2 Phase 05 authentication entities (`Session` and `AccountToken`):

| Prisma model | Physical table | Responsibility |
| --- | --- | --- |
| `User` | `users` | Application accounts (`STAFF` and `ADMIN`) |
| `Session` | `sessions` | Database-backed opaque sessions (SHA-256 hashed tokens, expiry, idle tracking, revocation) |
| `AccountToken` | `account_tokens` | Single-use purpose-bound tokens for account activation and password reset (SHA-256 hashed) |
| `Faculty` | `faculties` | Academic faculties within the single university |
| `Department` | `departments` | Academic departments belonging to a faculty |
| `AcademicStaff` | `academic_staff` | Official institutional academic staff profiles (1:1 with `User`), including `specializations`, `teaching_interests`, `website_url`, `office_location`, and `public_office_location` |
| `Qualification` | `qualifications` | Degrees and academic qualifications held by staff |
| `CourseTaught` | `courses_taught` | Representative courses taught by an academic staff member (informational profiling only; no LMS/enrollment) |
| `StaffExperience` | `staff_experiences` | Chronological academic (`ACADEMIC`) and professional (`PROFESSIONAL`) appointments |
| `StaffAchievement` | `staff_achievements` | Academic awards, recognitions, certifications, memberships, and honors (`AchievementCategory`) |
| `Publication` | `publications` | Unique research publications submitted for verification |
| `PublicationAuthor` | `publication_authors` | Ordered internal and external authorships for each publication |
| `ResearchArea` | `research_areas` | Controlled multidisciplinary research taxonomy with descriptions and `aliases` (Phase 14) |
| `ResearchAreaEmbedding` | `research_area_embeddings` | Versioned 384-d `pgvector` category embeddings for semantic classification (Phase 14) |
| `PublicationResearchArea` | `publication_research_areas` | Effective publication-to-research-area classifications (`MANUAL` or confirmed `MODEL`, linked to classification run & confirmer) |
| `PublicationClassificationRun` | `publication_classification_runs` | Auditable semantic classification & keyword extraction runs with taxonomy version and optimistic `review_revision` (Phase 14) |
| `PublicationClassificationSuggestion` | `publication_classification_suggestions` | Immutable model category suggestions (`similarity_score`, `rank`) and review decisions (Phase 14) |
| `PublicationKeywordSuggestion` | `publication_keyword_suggestions` | Source-grounded extracted keyword suggestions (`MODEL_GENERATED`) and review decisions (Phase 14) |
| `StaffResearchInterest` | `staff_research_interests` | Academic staff research interests (manual or suggested) |
| `ResearchEmbedding` | `research_embeddings` | Versioned 384-d `pgvector` storage for `ACADEMIC_PROFILE`, `PUBLICATION`, and `STAFF_RESEARCH_EXPERTISE` representations (Phase 13) |
| `IntelligenceJob` | `intelligence_jobs` | Durable PostgreSQL lease-based processing queue for embedding generation, classification, retries, and deduplication (Phases 13–14) |
| `PublicationReview` | `publication_reviews` | Immutable administrative verification decision history |

Migration `20261001000000_phase00_10_profile_alignment` adds the `ExperienceCategory` and `AchievementCategory` enums, the `courses_taught`, `staff_experiences`, and `staff_achievements` tables (all cascading on `academic_staff` deletion with `staff_id` indexes), and the additive `specializations`, `teaching_interests`, `website_url`, `office_location`, and `public_office_location` columns on `academic_staff` without altering previously applied migrations or existing records.

Migrations `20261301000000_phase13_intelligence_foundation` and `20261301000001_phase13_intelligence_constraints` extend `research_embeddings` (adding `ACADEMIC_PROFILE`, `STAFF_RESEARCH_EXPERTISE`, `EmbeddingStatus`, `model_revision`, `preprocessing_version`, `representation_version`, `normalized`, `source_generation`, `chunk_count`, `evidence_metadata`, `generated_at`, updated XOR check, and partial unique indexes) and add `intelligence_jobs` with `WHERE status = 'PENDING'` deduplication. See [intelligent-research-engine.md](intelligent-research-engine.md).

---

## 5. Entity relationship diagram

Derived directly from [apps/api/prisma/schema.prisma](../apps/api/prisma/schema.prisma):

```mermaid
erDiagram
    User ||--o| AcademicStaff : "has profile"
    User ||--o{ PublicationReview : "reviews"
    User ||--o{ Session : "holds sessions"
    User ||--o{ AccountToken : "has tokens"
    Faculty ||--o{ Department : "contains"
    Department ||--o{ AcademicStaff : "employs"
    AcademicStaff ||--o{ Qualification : "holds"
    AcademicStaff ||--o{ Publication : "submits"
    AcademicStaff ||--o{ PublicationAuthor : "authors"
    AcademicStaff ||--o{ StaffResearchInterest : "declares"
    AcademicStaff ||--o{ ResearchEmbedding : "has vectors"
    Publication ||--o{ PublicationAuthor : "credited to"
    Publication ||--o{ PublicationResearchArea : "classified under"
    Publication ||--o{ PublicationReview : "reviewed in"
    Publication ||--o{ ResearchEmbedding : "has vectors"
    ResearchArea ||--o{ PublicationResearchArea : "tags"
    ResearchArea ||--o{ StaffResearchInterest : "interests"

    User {
        string id PK
        string email UK
        string password_hash
        Role role
        UserStatus status
        datetime email_verified_at
        datetime last_login_at
        datetime created_at
        datetime updated_at
    }

    Faculty {
        string id PK
        string name UK
        string code UK
        string description
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    Department {
        string id PK
        string faculty_id FK
        string name
        string code UK
        string description
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    AcademicStaff {
        string id PK
        string user_id UK,FK
        string staff_code UK
        string first_name
        string last_name
        string middle_name
        string academic_title
        string department_id FK
        string academic_rank
        string biography
        string photo_url
        string orcid
        string scholar_url
        boolean public_email
        boolean is_profile_public
        datetime created_at
        datetime updated_at
    }

    Qualification {
        string id PK
        string staff_id FK
        string degree
        string field_of_study
        string institution
        int year
        string description
        datetime created_at
        datetime updated_at
    }

    Publication {
        string id PK
        string title
        string abstract
        PublicationType type
        int year
        string venue
        string doi UK
        string url
        string_array keywords
        PublicationStatus status
        datetime verified_at
        string submitted_by_id FK
        datetime created_at
        datetime updated_at
    }

    PublicationAuthor {
        string id PK
        string publication_id FK
        string staff_id FK
        string name
        int position
        boolean is_corresponding
        datetime created_at
    }

    ResearchArea {
        string id PK
        string name UK
        string slug UK
        string description
        boolean is_active
        datetime created_at
        datetime updated_at
    }

    PublicationResearchArea {
        string publication_id PK,FK
        string area_id PK,FK
        ClassificationSource source
        boolean is_confirmed
        float similarity_score
        boolean primary
        datetime created_at
        datetime updated_at
    }

    StaffResearchInterest {
        string staff_id PK,FK
        string area_id PK,FK
        ClassificationSource source
        boolean is_confirmed
        datetime created_at
        datetime updated_at
    }

    ResearchEmbedding {
        string id PK
        EmbeddingSourceType source_type
        string publication_id UK,FK
        string staff_id UK,FK
        string model
        string model_version
        int dimensions
        string content_hash
        vector_384 vector
        datetime created_at
        datetime updated_at
    }

    PublicationReview {
        string id PK
        string publication_id FK
        string reviewer_id FK
        ReviewDecision decision
        string notes
        string reason
        datetime reviewed_at
        datetime created_at
    }
```

---

## 6. Database field definitions and enumerations

### Enumerations

| Enum | Values |
| --- | --- |
| `Role` | `STAFF`, `ADMIN` |
| `UserStatus` | `INVITED`, `ACTIVE`, `INACTIVE` |
| `PublicationType` | `JOURNAL_ARTICLE`, `CONFERENCE_PAPER`, `BOOK`, `BOOK_CHAPTER`, `OTHER` |
| `PublicationStatus` | `DRAFT`, `PENDING`, `VERIFIED`, `REJECTED` |
| `ClassificationSource` | `MANUAL`, `MODEL` |
| `EmbeddingSourceType` | `PUBLICATION`, `STAFF` |
| `ReviewDecision` | `VERIFIED`, `REJECTED` |
| `AccountTokenPurpose` | `ACCOUNT_ACTIVATION`, `PASSWORD_RESET` |
| `InvitationDeliveryStatus` | `NOT_SENT`, `ACCEPTED`, `FAILED` |

### Key model notes

- **`User`**: Stores authentication email (`users.email`), nullable `password_hash` (for invited accounts prior to activation in Phase 05), `role`, `status`, `email_verified_at`, `last_login_at`, and Phase 07 invitation delivery metadata (`invitation_status`, `last_invited_at`, `last_invitation_accepted_at`). Public visitors do not have `User` records.
- **`AcademicStaff`**: Maintains a 1:1 link to `User` (`user_id` unique) and belongs to exactly one `Department` (`department_id`); faculty membership is derived from `Department.faculty` rather than duplicated. Name is stored structurally (`first_name`, `last_name`, optional `middle_name`, optional `academic_title`). `photo_url` stores an opaque local/object storage key (`<uuid>.webp`, never exposed directly). `public_email` (`default: false`) controls public email visibility; `is_profile_public` (`default: false` as of Phase 08) controls directory visibility.
- **`Faculty` & `Department`**: Support archival via `is_active` without deleting dependent historical research records. Department codes are institutionally unique (`departments.code`), while department names are unique within their faculty (`(faculty_id, name)`).
- **`Qualification`**: Stores `degree`, `field_of_study`, `institution`, `year`, and optional `description`.
- **`Publication`**: Stores `title`, `abstract` (required when `status <> 'DRAFT'`), `type`, `year` (nullable for `DRAFT`), `venue` (nullable for `DRAFT`), optional normalized `doi`, `url`, `keywords[]`, `status` (default `DRAFT`), `submission_revision`, `submitted_at`, `verified_at`, and `submitted_by_id`.
- **`PublicationAuthor`**: Stores ordered internal (`staff_id`) and external (`staff_id = NULL`, optional `affiliation`) authorships (`position >= 1`).
- **`PublicationReview`**: Stores immutable append-only administrative decisions bound uniquely to `(publication_id, submission_revision)`.

---

## 7. Primary keys, foreign keys, and relationships

- `User` 1:0..1 `AcademicStaff` (`academic_staff.user_id → users.id`)
- `Faculty` 1:N `Department` (`departments.faculty_id → faculties.id`)
- `Department` 1:N `AcademicStaff` (`academic_staff.department_id → departments.id`)
- `AcademicStaff` 1:N `Qualification` (`qualifications.staff_id → academic_staff.id`)
- `AcademicStaff` 1:N `Publication` (`publications.submitted_by_id → academic_staff.id`)
- `Publication` 1:N `PublicationAuthor` (`publication_authors.publication_id → publications.id`)
- `AcademicStaff` 1:N `PublicationAuthor` (`publication_authors.staff_id → academic_staff.id`, nullable for external authors)
- `Publication` 1:N `PublicationResearchArea` (`publication_research_areas.publication_id → publications.id`)
- `ResearchArea` 1:N `PublicationResearchArea` (`publication_research_areas.area_id → research_areas.id`)
- `AcademicStaff` 1:N `StaffResearchInterest` (`staff_research_interests.staff_id → academic_staff.id`)
- `ResearchArea` 1:N `StaffResearchInterest` (`staff_research_interests.area_id → research_areas.id`)
- `Publication` 1:N `PublicationReview` (`publication_reviews.publication_id → publications.id`)
- `User` 1:N `PublicationReview` (`publication_reviews.reviewer_id → users.id`)
- `Publication` 1:0..1 `ResearchEmbedding` (`research_embeddings.publication_id → publications.id`)
- `AcademicStaff` 1:0..1 `ResearchEmbedding` (`research_embeddings.staff_id → academic_staff.id`)

---

## 8. Unique constraints and SQL-enforced checks

### Prisma-declared unique constraints

- `users(email)`
- `faculties(name)`, `faculties(code)`
- `departments(code)`, `departments(faculty_id, name)`
- `academic_staff(user_id)`, `academic_staff(staff_code)`
- `publications(doi)`
- `publication_authors(publication_id, position)`
- `publication_authors(publication_id, staff_id)` (multiple `NULL` values permitted for external co-authors)
- `research_areas(name)`, `research_areas(slug)`
- `research_embeddings(publication_id)`, `research_embeddings(staff_id)`
- Composite PKs: `publication_research_areas(publication_id, area_id)`, `staff_research_interests(staff_id, area_id)`

### SQL-migration constraints (`20260401000001_phase04_integrity_constraints`)

These invariants are enforced directly by PostgreSQL beyond Prisma schema syntax:

| Constraint / Index | Table | Rule enforced |
| --- | --- | --- |
| `users_email_lower_key` | `users` | Unique `LOWER(email)` preventing case-variant duplicate accounts |
| `publications_doi_normalized_key` | `publications` | Partial unique `LOWER(doi) WHERE doi IS NOT NULL` |
| `publication_research_areas_one_primary_key` | `publication_research_areas` | Partial unique `(publication_id) WHERE primary = true` (at most one primary area) |
| `qualifications_year_check` | `qualifications` | `year BETWEEN 1900 AND 2100` |
| `publications_year_check` | `publications` | `year BETWEEN 1900 AND 2100` |
| `publications_abstract_required_non_draft_check` | `publications` | Non-empty trimmed abstract required whenever `status <> 'DRAFT'` |
| `publication_authors_position_check` | `publication_authors` | `position >= 1` |
| `publication_authors_name_check` | `publication_authors` | Non-empty trimmed author display name |
| `research_embeddings_source_xor_check` | `research_embeddings` | Exactly one valid FK (`publication_id` xor `staff_id`) matching `source_type` |
| `research_embeddings_dimensions_check` | `research_embeddings` | `dimensions > 0` |
| `publication_reviews_rejection_reason_check` | `publication_reviews` | Non-empty trimmed `reason` required when `decision = 'REJECTED'` |

Application-level rules (not DB-enforced in Phase 04): verifying reviewer holds `Role.ADMIN` (Phase 05/09), normalizing incoming DOI prefixes (`https://doi.org/`, `doi:`) via `normalizeDoi()`, and duplicate-title review workflow for DOI-less publications.

---

## 9. Database indexes

- `users(role, status)`
- `departments(faculty_id)`, `departments(is_active)`, `faculties(is_active)`
- `academic_staff(department_id)`, `academic_staff(is_profile_public)`, `academic_staff(academic_rank)`, `academic_staff(last_name, first_name)`
- Expression unique indexes: `faculties_name_lower_key`, `faculties_code_upper_key`, `departments_code_upper_key`, `departments_faculty_id_name_lower_key`, `academic_staff_staff_code_upper_key` (`UPPER(BTRIM(staff_code))`)
- `qualifications(staff_id)`, `qualifications(staff_id, year)`
- `research_areas(is_active)`
- `publications(status, year)`, `publications(status, submitted_at)`, `publications(type)`, `publications(year)`, `publications(submitted_by_id)`
- `publication_reviews(publication_id, submission_revision)` (unique), `publication_reviews(publication_id, reviewed_at)`, `publication_reviews(reviewer_id)`
- `publication_authors(publication_id)`, `publication_authors(staff_id)`
- `publication_research_areas(area_id)`, `publication_research_areas(publication_id, is_confirmed)`
- `staff_research_interests(area_id)`, `staff_research_interests(staff_id, source)`
- `research_embeddings(source_type)`
- `publication_reviews(publication_id, reviewed_at)`, `publication_reviews(reviewer_id)`

Speculative `pgvector` ANN indexes (`ivfflat` / `hnsw`) are intentionally omitted until Phase 13 finalizes the embedding model, dimensions, and distance metric.

---

## 10. Referential integrity, deletion, and archival rules

| Relationship | `ON DELETE` | Rationale |
| --- | --- | --- |
| `Department → Faculty` | `RESTRICT` | Prevents deleting a faculty with departments; archive via `is_active = false` |
| `AcademicStaff → Department` | `RESTRICT` | Prevents deleting a department with staff; archive via `is_active = false` |
| `AcademicStaff → User` | `RESTRICT` | Account deactivation (`status = 'INACTIVE'`) must preserve academic contributions |
| `Publication → AcademicStaff` (`submitted_by_id`) | `RESTRICT` | Preserves institutional publication history |
| `PublicationReview → Publication`, `User` | `RESTRICT` | Preserves immutable audit trail of administrative decisions |
| `PublicationResearchArea → ResearchArea`, `StaffResearchInterest → ResearchArea` | `RESTRICT` | Removing a taxonomy term cannot silently wipe classifications |
| `PublicationAuthor → AcademicStaff` | `SET NULL` | Preserves authorship attribution name if a link is detached while never deleting the publication |
| `Qualification → AcademicStaff` | `CASCADE` | Qualifications have no independent lifecycle outside their staff profile |
| `PublicationAuthor`, `PublicationResearchArea`, `ResearchEmbedding` → `Publication` | `CASCADE` | Child metadata belonging strictly to the publication |
| `StaffResearchInterest`, `ResearchEmbedding` → `AcademicStaff` | `CASCADE` | Derived/linked metadata belonging strictly to the staff record |

No blanket soft-delete column is added across all tables; lifecycle management uses `User.status`, `Faculty.isActive`, `Department.isActive`, `ResearchArea.isActive`, and `AcademicStaff.isProfilePublic`.

---

## 11. Publication authorship and DOI strategy

- **Single publication record**: Multiple co-authors share one `Publication` row linked via `PublicationAuthor` rows ordered by `position` (`1..N`).
- **Internal vs external authors**: Internal staff authors reference `staff_id`; external co-authors set `staff_id = NULL` and retain their `name`.
- **DOI normalization & duplicates**: Provided DOIs are normalized by stripping `https://doi.org/`, `http://dx.doi.org/`, and `doi:` prefixes and lowercasing (`normalizeDoi()`). Non-null DOIs are enforced unique at the DB level.
- **DOI-less duplicate detection (future Phase 09)**: Publications without a DOI will be checked for potential duplicates using normalized title + publication year + overlapping authors and surfaced for review rather than auto-merged.

---

## 12. Publication verification and analytics integrity rules

1. **Institutional publication counts**: Count unique `publications` rows (`WHERE status = 'VERIFIED'`), never `publication_authors` rows.
2. **Staff publication counts**: Count unique verified publications where the staff member appears in `publication_authors` (`staff_id`), not solely `submitted_by_id`.
3. **Public visibility**: Only `VERIFIED` publications appear in public listings, institutional analytics, expertise matching, and collaborator recommendations.
4. **Atomic verification (Phase 09)**: Approving or rejecting a publication must update `publications.status` (and `verified_at`) and insert a `publication_reviews` row inside a single Prisma `$transaction`.
5. **Departmental attribution (Phase 17)**: Multi-department papers contribute to each participating department's participation count, while institutional totals remain deduplicated across unique `Publication.id` values (and departmental totals are never summed to represent total university publications).

---

## 13. Research classification and embedding storage foundation

- **Classification confirmation**: Both `PublicationResearchArea` and `StaffResearchInterest` carry `source` (`MANUAL` | `MODEL`) and `isConfirmed` (`Boolean`). Unconfirmed `MODEL` suggestions (`isConfirmed = false`) must never be surfaced as verified research metadata or auto-added to public staff profiles.
- **Similarity score**: `PublicationResearchArea.similarityScore` stores raw model cosine similarity (never presented as calibrated probability).
- **Provisional embeddings (`research_embeddings`)**: Uses explicit nullable unique FKs (`publication_id`, `staff_id`) paired with `source_type` and `research_embeddings_source_xor_check`. The `vector(384)` column (`Unsupported("vector(384)")` in Prisma) and `dimensions = 384` are **provisional**; in Phase 13, once the Sentence Transformers model is finalized, a dedicated migration will adjust `vector(N)` (if `N ≠ 384`), add the appropriate pgvector index, and execute vector similarity queries via safe parameterized SQL (`prisma.$queryRaw`).

---

## 14. Migration process

Existing migration history is preserved intact:

1. `20260101000000_init` — Phase 00 baseline (`CREATE EXTENSION IF NOT EXISTS vector`, 12 tables, baseline indexes and FKs)
2. `20260401000000_phase04_schema_foundation` — Additive enums, columns, updated FK deletion policies, and indexes
3. `20260401000001_phase04_integrity_constraints` — PostgreSQL expression/partial unique indexes and `CHECK` constraints (separated so `PublicationStatus.DRAFT` is committed before its `CHECK` constraint references it)
4. `20260501000000_phase05_authentication` — `AccountTokenPurpose` enum, `sessions` and `account_tokens` tables, unique `token_hash` indexes, expiry/user indexes, cascading `user_id` FKs, and `expires_at > created_at` checks
5. `20260601000000_phase06_organization_uniqueness` — Case-insensitive unique indexes on `faculties(LOWER(BTRIM(name)))`, `faculties(UPPER(BTRIM(code)))`, `departments(UPPER(BTRIM(code)))`, `departments(faculty_id, LOWER(BTRIM(name)))`, plus `is_active` indexes for organizational filtering and summaries
6. `20260701000000_phase07_staff_management` — `InvitationDeliveryStatus` enum, `users` invitation delivery metadata columns (`invitation_status`, `last_invited_at`, `last_invitation_accepted_at`), case-insensitive `academic_staff_staff_code_upper_key` unique index (`UPPER(BTRIM(staff_code))`), and directory listing indexes (`users(role, status)`, `academic_staff(academic_rank)`, `academic_staff(last_name, first_name)`)
7. `20260801000000_phase08_academic_profile` — Sets `academic_staff.is_profile_public` column default to `false` for new profiles (preserving existing rows' stored visibility), plus indexes `qualifications(staff_id, year)`, `research_areas(is_active)`, and `staff_research_interests(staff_id, source)`
8. `20260901000000_phase09_publication_management` — Allows nullable `year`/`venue` on `DRAFT` publications (with updated `CHECK` constraints enforcing non-draft completeness), defaults `publications.status` to `DRAFT`, adds `submission_revision` and `submitted_at` (safely backfilling pre-existing non-draft rows), adds `publication_authors.affiliation`, and enforces unique `publication_reviews(publication_id, submission_revision)`

Commands:

```bash
pnpm db:validate   # Validate prisma/schema.prisma
pnpm db:generate   # Generate Prisma Client
pnpm db:migrate    # Apply migrations in development (prisma migrate dev)
pnpm db:deploy     # Apply committed migrations in CI/staging/prod (prisma migrate deploy)
pnpm db:status     # Inspect migration status (prisma migrate status)
```

Never use `prisma db push` in place of committed migrations and never run `prisma migrate reset` against a shared database.

---

## 15. Seed process and test database safety

[apps/api/prisma/seed.ts](../apps/api/prisma/seed.ts) populates a fictional `@example.edu` university dataset:

- Guarded to `NODE_ENV` in `{"development", "test"}` (throws in `production`)
- Uses deterministic seed UUIDs and `upsert` inside a transaction — zero `TRUNCATE` or `deleteMany`, preserving unrelated rows and safe to run repeatedly
- Contains no active administrator password and no fake embeddings or model scores

Run locally (after applying migrations):

```bash
pnpm db:seed
```

Database integration tests ([apps/api/tests/database.integration.test.ts](../apps/api/tests/database.integration.test.ts)) require an explicit `TEST_DATABASE_URL` whose database name contains `test` (for example `aspras_test`), refusing to run against the primary development or production database.

---

## 16. Data privacy considerations

- `users.password_hash` is never returned in standard API DTOs (select explicit safe projections rather than serializing full Prisma models).
- `academic_staff.public_email` and `is_profile_public` govern public exposure in future directory endpoints.
- Fictional development seed records use reserved `@example.edu` addresses and must never be deployed publicly.
