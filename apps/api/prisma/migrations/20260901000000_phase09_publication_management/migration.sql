-- Phase 09: Research Publication Management lifecycle, draft support, external author affiliations,
-- submission revisions, and per-revision unique review enforcement.

-- 1. Allow incomplete DRAFT publications without storing placeholder year/venue values,
--    and track submission revisions & timestamps.
ALTER TABLE "publications"
  ALTER COLUMN "year" DROP NOT NULL,
  ALTER COLUMN "venue" DROP NOT NULL,
  ALTER COLUMN "status" SET DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS "submission_revision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "submitted_at" TIMESTAMP(3);

-- Backfill pre-existing non-draft publications (e.g., Phase 04 seed rows) safely
UPDATE "publications"
SET
  "submission_revision" = 1,
  "submitted_at" = COALESCE("submitted_at", "verified_at", "created_at")
WHERE "status" <> 'DRAFT' AND "submission_revision" = 0;

-- Replace year CHECK constraint so DRAFT may omit year while non-draft requires valid year
ALTER TABLE "publications"
  DROP CONSTRAINT IF EXISTS "publications_year_check";

ALTER TABLE "publications"
  ADD CONSTRAINT "publications_year_check"
  CHECK (
    ("year" IS NULL AND "status" = 'DRAFT')
    OR ("year" >= 1900 AND "year" <= 2100)
  ),
  ADD CONSTRAINT "publications_venue_required_non_draft_check"
  CHECK ("status" = 'DRAFT' OR length(btrim(COALESCE("venue", ''))) > 0),
  ADD CONSTRAINT "publications_submission_revision_check"
  CHECK ("submission_revision" >= 0);

CREATE INDEX IF NOT EXISTS "publications_status_submitted_at_idx"
  ON "publications"("status", "submitted_at");

CREATE INDEX IF NOT EXISTS "publications_type_idx"
  ON "publications"("type");

-- 2. Optional external author affiliation
ALTER TABLE "publication_authors"
  ADD COLUMN IF NOT EXISTS "affiliation" TEXT;

-- 3. Bind each administrative review decision to a specific submission revision (at most one per cycle)
ALTER TABLE "publication_reviews"
  ADD COLUMN IF NOT EXISTS "submission_revision" INTEGER NOT NULL DEFAULT 1;

CREATE UNIQUE INDEX IF NOT EXISTS "publication_reviews_publication_id_submission_revision_key"
  ON "publication_reviews"("publication_id", "submission_revision");
