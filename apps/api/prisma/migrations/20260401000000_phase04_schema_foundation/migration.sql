-- Phase 04: Schema foundation (enums, columns, relations, and indexes)
-- Preserves 20260101000000_init and applies safe, data-preserving transformations.

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('INVITED', 'ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PublicationType" AS ENUM ('JOURNAL_ARTICLE', 'CONFERENCE_PAPER', 'BOOK', 'BOOK_CHAPTER', 'OTHER');

-- CreateEnum
CREATE TYPE "ClassificationSource" AS ENUM ('MANUAL', 'MODEL');

-- CreateEnum
CREATE TYPE "EmbeddingSourceType" AS ENUM ('PUBLICATION', 'STAFF');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('VERIFIED', 'REJECTED');

-- AlterEnum
ALTER TYPE "PublicationStatus" ADD VALUE 'DRAFT';

-- DropForeignKey (recreated below with explicit ON DELETE policies)
ALTER TABLE "qualifications" DROP CONSTRAINT "qualifications_staff_id_fkey";
ALTER TABLE "publication_authors" DROP CONSTRAINT "publication_authors_publication_id_fkey";
ALTER TABLE "publication_research_areas" DROP CONSTRAINT "publication_research_areas_publication_id_fkey";
ALTER TABLE "staff_research_interests" DROP CONSTRAINT "staff_research_interests_staff_id_fkey";
ALTER TABLE "research_embeddings" DROP CONSTRAINT "research_embeddings_publication_id_fkey";

-- AlterTable: users
ALTER TABLE "users"
  ADD COLUMN "email_verified_at" TIMESTAMP(3),
  ADD COLUMN "last_login_at" TIMESTAMP(3),
  ADD COLUMN "status" "UserStatus" NOT NULL DEFAULT 'INVITED',
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "users" SET "status" = 'ACTIVE' WHERE "active" = true;
ALTER TABLE "users" DROP COLUMN "active";
ALTER TABLE "users" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: faculties
ALTER TABLE "faculties"
  ADD COLUMN "code" TEXT,
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "faculties" SET "code" = UPPER(SUBSTRING(REGEXP_REPLACE("name", '[^A-Za-z0-9]+', '', 'g'), 1, 8)) || '_' || SUBSTRING("id", 1, 4) WHERE "code" IS NULL;
ALTER TABLE "faculties" ALTER COLUMN "code" SET NOT NULL;
ALTER TABLE "faculties" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: departments
ALTER TABLE "departments"
  ADD COLUMN "code" TEXT,
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "departments" SET "code" = UPPER(SUBSTRING(REGEXP_REPLACE("name", '[^A-Za-z0-9]+', '', 'g'), 1, 8)) || '_' || SUBSTRING("id", 1, 4) WHERE "code" IS NULL;
ALTER TABLE "departments" ALTER COLUMN "code" SET NOT NULL;
ALTER TABLE "departments" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: academic_staff
ALTER TABLE "academic_staff"
  ADD COLUMN "academic_title" TEXT,
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "first_name" TEXT,
  ADD COLUMN "is_profile_public" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "last_name" TEXT,
  ADD COLUMN "middle_name" TEXT,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "academic_staff"
SET
  "first_name" = SPLIT_PART(BTRIM("full_name"), ' ', 1),
  "last_name" = COALESCE(NULLIF(REGEXP_REPLACE(BTRIM("full_name"), '^[^ ]+\s*', ''), ''), SPLIT_PART(BTRIM("full_name"), ' ', 1))
WHERE "first_name" IS NULL OR "last_name" IS NULL;

ALTER TABLE "academic_staff" ALTER COLUMN "first_name" SET NOT NULL;
ALTER TABLE "academic_staff" ALTER COLUMN "last_name" SET NOT NULL;
ALTER TABLE "academic_staff" DROP COLUMN "full_name";
ALTER TABLE "academic_staff" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: qualifications
ALTER TABLE "qualifications"
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "field_of_study" TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "qualifications" ALTER COLUMN "field_of_study" DROP DEFAULT;
ALTER TABLE "qualifications" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: publications
ALTER TABLE "publications"
  ADD COLUMN "verified_at" TIMESTAMP(3),
  ALTER COLUMN "abstract" DROP NOT NULL,
  ALTER COLUMN "type" TYPE "PublicationType" USING (
    CASE UPPER("type")
      WHEN 'JOURNAL_ARTICLE' THEN 'JOURNAL_ARTICLE'::"PublicationType"
      WHEN 'CONFERENCE_PAPER' THEN 'CONFERENCE_PAPER'::"PublicationType"
      WHEN 'BOOK' THEN 'BOOK'::"PublicationType"
      WHEN 'BOOK_CHAPTER' THEN 'BOOK_CHAPTER'::"PublicationType"
      ELSE 'OTHER'::"PublicationType"
    END
  );

-- AlterTable: publication_authors
ALTER TABLE "publication_authors"
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "is_corresponding" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: research_areas
ALTER TABLE "research_areas"
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "slug" TEXT,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "research_areas" SET "slug" = LOWER(REGEXP_REPLACE(BTRIM("name"), '[^A-Za-z0-9]+', '-', 'g')) WHERE "slug" IS NULL;
ALTER TABLE "research_areas" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "research_areas" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: publication_research_areas
ALTER TABLE "publication_research_areas"
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "is_confirmed" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "similarity_score" DOUBLE PRECISION,
  ADD COLUMN "source" "ClassificationSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "publication_research_areas" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: staff_research_interests
ALTER TABLE "staff_research_interests"
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "is_confirmed" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "source" "ClassificationSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "staff_research_interests" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable: research_embeddings
ALTER TABLE "research_embeddings"
  DROP CONSTRAINT "research_embeddings_pkey",
  ADD COLUMN "content_hash" TEXT,
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "dimensions" INTEGER NOT NULL DEFAULT 384,
  ADD COLUMN "id" TEXT,
  ADD COLUMN "model_version" TEXT NOT NULL DEFAULT 'provisional',
  ADD COLUMN "source_type" "EmbeddingSourceType" NOT NULL DEFAULT 'PUBLICATION',
  ADD COLUMN "staff_id" TEXT,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "publication_id" DROP NOT NULL;

UPDATE "research_embeddings" SET "id" = "publication_id" WHERE "id" IS NULL;
ALTER TABLE "research_embeddings" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "research_embeddings" ALTER COLUMN "source_type" DROP DEFAULT;
ALTER TABLE "research_embeddings" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "research_embeddings" ADD CONSTRAINT "research_embeddings_pkey" PRIMARY KEY ("id");

-- AlterTable: publication_reviews
ALTER TABLE "publication_reviews"
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "decision" TYPE "ReviewDecision" USING (
    CASE "decision"::TEXT
      WHEN 'VERIFIED' THEN 'VERIFIED'::"ReviewDecision"
      ELSE 'REJECTED'::"ReviewDecision"
    END
  );

-- CreateIndex
CREATE UNIQUE INDEX "faculties_code_key" ON "faculties"("code");
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");
CREATE INDEX "departments_faculty_id_idx" ON "departments"("faculty_id");
CREATE INDEX "academic_staff_department_id_idx" ON "academic_staff"("department_id");
CREATE INDEX "academic_staff_is_profile_public_idx" ON "academic_staff"("is_profile_public");
CREATE INDEX "qualifications_staff_id_idx" ON "qualifications"("staff_id");
CREATE INDEX "publications_year_idx" ON "publications"("year");
CREATE INDEX "publications_submitted_by_id_idx" ON "publications"("submitted_by_id");
CREATE INDEX "publication_authors_publication_id_idx" ON "publication_authors"("publication_id");
CREATE INDEX "publication_authors_staff_id_idx" ON "publication_authors"("staff_id");
CREATE UNIQUE INDEX "research_areas_slug_key" ON "research_areas"("slug");
CREATE INDEX "publication_research_areas_area_id_idx" ON "publication_research_areas"("area_id");
CREATE INDEX "publication_research_areas_publication_id_is_confirmed_idx" ON "publication_research_areas"("publication_id", "is_confirmed");
CREATE INDEX "staff_research_interests_area_id_idx" ON "staff_research_interests"("area_id");
CREATE UNIQUE INDEX "research_embeddings_publication_id_key" ON "research_embeddings"("publication_id");
CREATE UNIQUE INDEX "research_embeddings_staff_id_key" ON "research_embeddings"("staff_id");
CREATE INDEX "research_embeddings_source_type_idx" ON "research_embeddings"("source_type");
CREATE INDEX "publication_reviews_publication_id_reviewed_at_idx" ON "publication_reviews"("publication_id", "reviewed_at");
CREATE INDEX "publication_reviews_reviewer_id_idx" ON "publication_reviews"("reviewer_id");

-- AddForeignKey
ALTER TABLE "qualifications" ADD CONSTRAINT "qualifications_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "publication_authors" ADD CONSTRAINT "publication_authors_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "publication_research_areas" ADD CONSTRAINT "publication_research_areas_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_research_interests" ADD CONSTRAINT "staff_research_interests_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "research_embeddings" ADD CONSTRAINT "research_embeddings_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "research_embeddings" ADD CONSTRAINT "research_embeddings_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
