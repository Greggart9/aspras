-- Phase 14: Integrity constraints and case-insensitive uniqueness for
-- research_areas, research_area_embeddings, classification runs, and suggestions.

CREATE UNIQUE INDEX IF NOT EXISTS "research_areas_name_lower_key"
  ON "research_areas" (LOWER("name"));

CREATE UNIQUE INDEX IF NOT EXISTS "research_areas_slug_lower_key"
  ON "research_areas" (LOWER("slug"));

ALTER TABLE "research_area_embeddings"
  ADD CONSTRAINT "research_area_embeddings_dimensions_check"
  CHECK ("dimensions" > 0);

ALTER TABLE "publication_classification_runs"
  ADD CONSTRAINT "pub_cls_run_threshold_check"
  CHECK ("similarity_threshold" >= -1.0 AND "similarity_threshold" <= 1.0),
  ADD CONSTRAINT "pub_cls_run_max_labels_check"
  CHECK ("max_suggested_labels" >= 1 AND "max_suggested_labels" <= 10),
  ADD CONSTRAINT "pub_cls_run_review_revision_check"
  CHECK ("review_revision" >= 0);

ALTER TABLE "publication_classification_suggestions"
  ADD CONSTRAINT "pub_cls_sugg_rank_check"
  CHECK ("rank" >= 1),
  ADD CONSTRAINT "pub_cls_sugg_similarity_check"
  CHECK ("similarity_score" >= -1.0 AND "similarity_score" <= 1.0);

ALTER TABLE "publication_keyword_suggestions"
  ADD CONSTRAINT "pub_kw_sugg_rank_check"
  CHECK ("rank" >= 1),
  ADD CONSTRAINT "pub_kw_sugg_phrase_nonempty_check"
  CHECK (length(btrim("phrase")) > 0 AND length(btrim("normalized_phrase")) > 0);
