-- Phase 04: PostgreSQL-enforced integrity constraints and partial/expression unique indexes.
-- Separated from 20260401000000_phase04_schema_foundation so newly added enum value 'DRAFT'
-- is committed before being referenced in a CHECK constraint.

-- Case-insensitive unique normalized user email
CREATE UNIQUE INDEX "users_email_lower_key" ON "users" (LOWER("email"));

-- Case-insensitive unique normalized non-null DOI
CREATE UNIQUE INDEX "publications_doi_normalized_key" ON "publications" (LOWER("doi")) WHERE "doi" IS NOT NULL;

-- Enforce at most one primary research area per publication
CREATE UNIQUE INDEX "publication_research_areas_one_primary_key"
  ON "publication_research_areas" ("publication_id")
  WHERE "primary" = true;

-- Qualification year bounds
ALTER TABLE "qualifications"
  ADD CONSTRAINT "qualifications_year_check"
  CHECK ("year" >= 1900 AND "year" <= 2100);

-- Publication year bounds and non-empty abstract for non-draft publications
ALTER TABLE "publications"
  ADD CONSTRAINT "publications_year_check"
  CHECK ("year" >= 1900 AND "year" <= 2100),
  ADD CONSTRAINT "publications_abstract_required_non_draft_check"
  CHECK ("status" = 'DRAFT' OR length(btrim(COALESCE("abstract", ''))) > 0);

-- Publication author ordering and non-empty author display name
ALTER TABLE "publication_authors"
  ADD CONSTRAINT "publication_authors_position_check"
  CHECK ("position" >= 1),
  ADD CONSTRAINT "publication_authors_name_check"
  CHECK (length(btrim("name")) > 0);

-- Exactly one valid embedding source relationship matching source_type
ALTER TABLE "research_embeddings"
  ADD CONSTRAINT "research_embeddings_source_xor_check"
  CHECK (
    ("source_type" = 'PUBLICATION' AND "publication_id" IS NOT NULL AND "staff_id" IS NULL)
    OR
    ("source_type" = 'STAFF' AND "staff_id" IS NOT NULL AND "publication_id" IS NULL)
  ),
  ADD CONSTRAINT "research_embeddings_dimensions_check"
  CHECK ("dimensions" > 0);

-- Rejection decisions must include a non-empty rejection reason
ALTER TABLE "publication_reviews"
  ADD CONSTRAINT "publication_reviews_rejection_reason_check"
  CHECK ("decision" <> 'REJECTED' OR length(btrim(COALESCE("reason", ''))) > 0);
