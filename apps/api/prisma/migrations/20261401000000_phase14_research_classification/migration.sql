-- Phase 14: Intelligent Research Classification and Keyword Extraction.
-- Additive migration adding ResearchArea aliases, ResearchAreaEmbedding,
-- PublicationClassificationRun, PublicationClassificationSuggestion,
-- PublicationKeywordSuggestion, and provenance fields on PublicationResearchArea.

ALTER TYPE "EmbeddingSourceType" ADD VALUE IF NOT EXISTS 'RESEARCH_AREA';
ALTER TYPE "EmbeddingSourceType" ADD VALUE IF NOT EXISTS 'PUBLICATION_CLASSIFICATION';
ALTER TYPE "IntelligenceSourceEntityType" ADD VALUE IF NOT EXISTS 'RESEARCH_AREA';

CREATE TYPE "ClassificationRunStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'AWAITING_REVIEW',
  'CONFIRMED',
  'NO_MATCH',
  'FAILED',
  'STALE'
);

CREATE TYPE "SuggestionReviewDecision" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'REJECTED'
);

CREATE TYPE "KeywordSource" AS ENUM (
  'MODEL_GENERATED',
  'MANUALLY_ADDED'
);

ALTER TABLE "research_areas"
  ADD COLUMN "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "research_area_embeddings" (
  "id" TEXT NOT NULL,
  "area_id" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "model_revision" TEXT NOT NULL DEFAULT 'unresolved',
  "preprocessing_version" TEXT NOT NULL DEFAULT 'v1',
  "representation_version" TEXT NOT NULL DEFAULT 'v1',
  "dimensions" INTEGER NOT NULL DEFAULT 384,
  "normalized" BOOLEAN NOT NULL DEFAULT true,
  "status" "EmbeddingStatus" NOT NULL DEFAULT 'PENDING',
  "content_hash" TEXT,
  "vector" vector(384),
  "generated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "research_area_embeddings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "research_area_embeddings_area_id_fkey"
    FOREIGN KEY ("area_id") REFERENCES "research_areas"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "research_area_embeddings_area_model_unique_idx"
  ON "research_area_embeddings" ("area_id", "model", "model_revision", "representation_version");
CREATE INDEX "research_area_embeddings_area_id_idx" ON "research_area_embeddings" ("area_id");
CREATE INDEX "research_area_embeddings_status_model_idx"
  ON "research_area_embeddings" ("status", "model", "model_revision");

CREATE TABLE "publication_classification_runs" (
  "id" TEXT NOT NULL,
  "publication_id" TEXT NOT NULL,
  "source_content_hash" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "model_revision" TEXT NOT NULL,
  "taxonomy_version" TEXT NOT NULL,
  "methodology_version" TEXT NOT NULL DEFAULT 'embedding-cosine-multilabel-v1',
  "similarity_threshold" DOUBLE PRECISION NOT NULL,
  "max_suggested_labels" INTEGER NOT NULL,
  "keyword_config" JSONB,
  "status" "ClassificationRunStatus" NOT NULL DEFAULT 'PENDING',
  "review_revision" INTEGER NOT NULL DEFAULT 0,
  "reviewed_at" TIMESTAMP(3),
  "reviewed_by_id" TEXT,
  "review_note" TEXT,
  "error_code" TEXT,
  "generated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "publication_classification_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "publication_classification_runs_publication_id_fkey"
    FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "publication_classification_runs_reviewed_by_id_fkey"
    FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "pub_cls_runs_pub_created_idx"
  ON "publication_classification_runs" ("publication_id", "created_at");
CREATE INDEX "pub_cls_runs_pub_status_idx"
  ON "publication_classification_runs" ("publication_id", "status");
CREATE INDEX "pub_cls_runs_taxonomy_version_idx"
  ON "publication_classification_runs" ("taxonomy_version");

CREATE TABLE "publication_classification_suggestions" (
  "id" TEXT NOT NULL,
  "run_id" TEXT NOT NULL,
  "area_id" TEXT NOT NULL,
  "similarity_score" DOUBLE PRECISION NOT NULL,
  "rank" INTEGER NOT NULL,
  "decision" "SuggestionReviewDecision" NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "publication_classification_suggestions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "pub_cls_sugg_run_id_fkey"
    FOREIGN KEY ("run_id") REFERENCES "publication_classification_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "pub_cls_sugg_area_id_fkey"
    FOREIGN KEY ("area_id") REFERENCES "research_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "pub_cls_sugg_reviewed_by_id_fkey"
    FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "pub_cls_sugg_run_area_unique_idx"
  ON "publication_classification_suggestions" ("run_id", "area_id");
CREATE INDEX "pub_cls_sugg_run_rank_idx" ON "publication_classification_suggestions" ("run_id", "rank");
CREATE INDEX "pub_cls_sugg_area_id_idx" ON "publication_classification_suggestions" ("area_id");

CREATE TABLE "publication_keyword_suggestions" (
  "id" TEXT NOT NULL,
  "run_id" TEXT NOT NULL,
  "publication_id" TEXT NOT NULL,
  "phrase" TEXT NOT NULL,
  "normalized_phrase" TEXT NOT NULL,
  "relevance_score" DOUBLE PRECISION NOT NULL,
  "rank" INTEGER NOT NULL,
  "source" "KeywordSource" NOT NULL DEFAULT 'MODEL_GENERATED',
  "decision" "SuggestionReviewDecision" NOT NULL DEFAULT 'PENDING',
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "publication_keyword_suggestions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "pub_kw_sugg_run_id_fkey"
    FOREIGN KEY ("run_id") REFERENCES "publication_classification_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "pub_kw_sugg_publication_id_fkey"
    FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "pub_kw_sugg_reviewed_by_id_fkey"
    FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "pub_kw_sugg_run_phrase_unique_idx"
  ON "publication_keyword_suggestions" ("run_id", "normalized_phrase");
CREATE INDEX "pub_kw_sugg_pub_decision_idx"
  ON "publication_keyword_suggestions" ("publication_id", "decision");
CREATE INDEX "pub_kw_sugg_run_rank_idx" ON "publication_keyword_suggestions" ("run_id", "rank");

ALTER TABLE "publication_research_areas"
  ADD COLUMN "classification_run_id" TEXT,
  ADD COLUMN "confirmed_by_id" TEXT,
  ADD COLUMN "confirmed_at" TIMESTAMP(3),
  ADD CONSTRAINT "pub_research_areas_cls_run_id_fkey"
    FOREIGN KEY ("classification_run_id") REFERENCES "publication_classification_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "pub_research_areas_confirmed_by_id_fkey"
    FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
