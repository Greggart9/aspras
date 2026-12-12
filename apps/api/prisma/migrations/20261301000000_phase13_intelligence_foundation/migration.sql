-- Phase 13: Intelligent Research Engine & Academic Profile Intelligence Foundation.
-- Additive migration extending research_embeddings for distinct representation types,
-- model revision/freshness tracking, and adding durable intelligence_jobs orchestration.

CREATE EXTENSION IF NOT EXISTS vector;

ALTER TYPE "EmbeddingSourceType" ADD VALUE IF NOT EXISTS 'ACADEMIC_PROFILE';
ALTER TYPE "EmbeddingSourceType" ADD VALUE IF NOT EXISTS 'STAFF_RESEARCH_EXPERTISE';

CREATE TYPE "EmbeddingStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'READY',
  'STALE',
  'FAILED',
  'INELIGIBLE'
);

CREATE TYPE "IntelligenceSourceEntityType" AS ENUM (
  'ACADEMIC_STAFF',
  'PUBLICATION'
);

CREATE TYPE "IntelligenceJobStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'CANCELLED'
);

-- Drop single-row unique indexes & legacy XOR check so staff can hold both
-- ACADEMIC_PROFILE and STAFF_RESEARCH_EXPERTISE representations and versioned records.
DROP INDEX IF EXISTS "research_embeddings_publication_id_key";
DROP INDEX IF EXISTS "research_embeddings_staff_id_key";
DROP INDEX IF EXISTS "research_embeddings_source_type_idx";

ALTER TABLE "research_embeddings"
  DROP CONSTRAINT IF EXISTS "research_embeddings_source_xor_check",
  ALTER COLUMN "model_version" SET DEFAULT 'v1',
  ADD COLUMN "model_revision" TEXT NOT NULL DEFAULT 'unresolved',
  ADD COLUMN "preprocessing_version" TEXT NOT NULL DEFAULT 'v1',
  ADD COLUMN "representation_version" TEXT NOT NULL DEFAULT 'v1',
  ADD COLUMN "normalized" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "status" "EmbeddingStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "source_generation" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "chunk_count" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "evidence_metadata" JSONB,
  ADD COLUMN "generated_at" TIMESTAMP(3);

CREATE INDEX "research_embeddings_source_type_status_idx"
  ON "research_embeddings" ("source_type", "status");
CREATE INDEX "research_embeddings_publication_id_idx"
  ON "research_embeddings" ("publication_id");
CREATE INDEX "research_embeddings_staff_id_idx"
  ON "research_embeddings" ("staff_id");
CREATE INDEX "research_embeddings_model_rev_ver_idx"
  ON "research_embeddings" ("model", "model_revision", "representation_version");

CREATE TABLE "intelligence_jobs" (
  "id" TEXT NOT NULL,
  "source_entity_type" "IntelligenceSourceEntityType" NOT NULL,
  "source_id" TEXT NOT NULL,
  "representation_type" "EmbeddingSourceType" NOT NULL,
  "requested_content_hash" TEXT,
  "requested_generation" INTEGER NOT NULL DEFAULT 1,
  "model" TEXT NOT NULL,
  "model_revision" TEXT,
  "representation_version" TEXT NOT NULL DEFAULT 'v1',
  "status" "IntelligenceJobStatus" NOT NULL DEFAULT 'PENDING',
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "next_retry_at" TIMESTAMP(3),
  "lease_expires_at" TIMESTAMP(3),
  "worker_id" TEXT,
  "error_code" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "intelligence_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "intelligence_jobs_status_next_retry_at_idx"
  ON "intelligence_jobs" ("status", "next_retry_at");
CREATE INDEX "intelligence_jobs_status_lease_expires_at_idx"
  ON "intelligence_jobs" ("status", "lease_expires_at");
CREATE INDEX "intelligence_jobs_source_lookup_idx"
  ON "intelligence_jobs" ("source_entity_type", "source_id", "representation_type");
