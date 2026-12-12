-- Phase 13: PostgreSQL check constraints and partial unique indexes for
-- research_embeddings and intelligence_jobs.
-- Split from 20261301000000_phase13_intelligence_foundation so newly added
-- EmbeddingSourceType enum values are committed before being referenced in CHECK.

ALTER TABLE "research_embeddings"
  ADD CONSTRAINT "research_embeddings_source_xor_check"
  CHECK (
    ("source_type" = 'PUBLICATION' AND "publication_id" IS NOT NULL AND "staff_id" IS NULL)
    OR
    (
      "source_type" IN ('ACADEMIC_PROFILE', 'STAFF_RESEARCH_EXPERTISE', 'STAFF')
      AND "staff_id" IS NOT NULL
      AND "publication_id" IS NULL
    )
  ),
  ADD CONSTRAINT "research_embeddings_chunk_count_check"
  CHECK ("chunk_count" >= 1),
  ADD CONSTRAINT "research_embeddings_source_generation_check"
  CHECK ("source_generation" >= 1);

-- Prevent duplicate active rows for the same source + representation + model configuration
CREATE UNIQUE INDEX "research_embeddings_pub_model_unique_idx"
  ON "research_embeddings" ("publication_id", "source_type", "model", "model_revision", "representation_version")
  WHERE "publication_id" IS NOT NULL;

CREATE UNIQUE INDEX "research_embeddings_staff_model_unique_idx"
  ON "research_embeddings" ("staff_id", "source_type", "model", "model_revision", "representation_version")
  WHERE "staff_id" IS NOT NULL;

-- Deduplicate pending jobs per (source_entity_type, source_id, representation_type)
-- while allowing one new PENDING job to queue cleanly when an older job is PROCESSING.
CREATE UNIQUE INDEX "intelligence_jobs_pending_dedup_idx"
  ON "intelligence_jobs" ("source_entity_type", "source_id", "representation_type")
  WHERE "status" = 'PENDING';
