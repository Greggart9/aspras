-- Phase 06: Case-insensitive organizational uniqueness constraints and active-status indexes
-- Preserves all Phase 00, 04, and 05 migrations and existing fictional development records.

-- Case-insensitive unique faculty name and uppercase faculty code
CREATE UNIQUE INDEX "faculties_name_lower_key" ON "faculties" (LOWER(BTRIM("name")));
CREATE UNIQUE INDEX "faculties_code_upper_key" ON "faculties" (UPPER(BTRIM("code")));

-- Case-insensitive unique institutional department code and per-faculty department name
CREATE UNIQUE INDEX "departments_code_upper_key" ON "departments" (UPPER(BTRIM("code")));
CREATE UNIQUE INDEX "departments_faculty_id_name_lower_key"
  ON "departments" ("faculty_id", LOWER(BTRIM("name")));

-- Indexes supporting active/archived filtering and summary counts
CREATE INDEX "faculties_is_active_idx" ON "faculties" ("is_active");
CREATE INDEX "departments_is_active_idx" ON "departments" ("is_active");
CREATE INDEX "departments_faculty_id_is_active_idx" ON "departments" ("faculty_id", "is_active");
