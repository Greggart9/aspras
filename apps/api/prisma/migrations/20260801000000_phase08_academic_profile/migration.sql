-- Phase 08: Academic Staff Profile defaults and query indexes
-- Sets newly created academic staff profiles to private by default without
-- modifying existing rows' persisted visibility choices.
ALTER TABLE "academic_staff"
  ALTER COLUMN "is_profile_public" SET DEFAULT false;

-- Indexes supporting qualification ordering, active taxonomy retrieval, and
-- source-scoped research interest updates.
CREATE INDEX IF NOT EXISTS "qualifications_staff_id_year_idx"
  ON "qualifications"("staff_id", "year");

CREATE INDEX IF NOT EXISTS "research_areas_is_active_idx"
  ON "research_areas"("is_active");

CREATE INDEX IF NOT EXISTS "staff_research_interests_staff_id_source_idx"
  ON "staff_research_interests"("staff_id", "source");
