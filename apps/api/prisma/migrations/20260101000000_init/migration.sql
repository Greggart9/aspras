CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE "Role" AS ENUM ('STAFF', 'ADMIN');

CREATE TYPE "PublicationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

CREATE TABLE "users" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT,
  "role" "Role" NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "faculties" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  CONSTRAINT "faculties_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "departments" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "faculty_id" TEXT NOT NULL,
  CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "academic_staff" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "staff_code" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "department_id" TEXT NOT NULL,
  "academic_rank" TEXT NOT NULL,
  "biography" TEXT,
  "photo_url" TEXT,
  "orcid" TEXT,
  "scholar_url" TEXT,
  "public_email" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "academic_staff_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "qualifications" (
  "id" TEXT NOT NULL,
  "staff_id" TEXT NOT NULL,
  "degree" TEXT NOT NULL,
  "institution" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  CONSTRAINT "qualifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "publications" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "abstract" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "venue" TEXT NOT NULL,
  "doi" TEXT,
  "url" TEXT,
  "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "status" "PublicationStatus" NOT NULL DEFAULT 'PENDING',
  "submitted_by_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "publications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "publication_authors" (
  "id" TEXT NOT NULL,
  "publication_id" TEXT NOT NULL,
  "staff_id" TEXT,
  "name" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  CONSTRAINT "publication_authors_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "research_areas" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  CONSTRAINT "research_areas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "publication_research_areas" (
  "publication_id" TEXT NOT NULL,
  "area_id" TEXT NOT NULL,
  "primary" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "publication_research_areas_pkey" PRIMARY KEY ("publication_id", "area_id")
);

CREATE TABLE "staff_research_interests" (
  "staff_id" TEXT NOT NULL,
  "area_id" TEXT NOT NULL,
  CONSTRAINT "staff_research_interests_pkey" PRIMARY KEY ("staff_id", "area_id")
);

CREATE TABLE "research_embeddings" (
  "publication_id" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "vector" vector(384),
  CONSTRAINT "research_embeddings_pkey" PRIMARY KEY ("publication_id")
);

CREATE TABLE "publication_reviews" (
  "id" TEXT NOT NULL,
  "publication_id" TEXT NOT NULL,
  "reviewer_id" TEXT NOT NULL,
  "decision" "PublicationStatus" NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "publication_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users" ("email");

CREATE UNIQUE INDEX "faculties_name_key" ON "faculties" ("name");

CREATE UNIQUE INDEX "departments_faculty_id_name_key" ON "departments" ("faculty_id", "name");

CREATE UNIQUE INDEX "academic_staff_user_id_key" ON "academic_staff" ("user_id");

CREATE UNIQUE INDEX "academic_staff_staff_code_key" ON "academic_staff" ("staff_code");

CREATE UNIQUE INDEX "publications_doi_key" ON "publications" ("doi");

CREATE INDEX "publications_status_year_idx" ON "publications" ("status", "year");

CREATE UNIQUE INDEX "publication_authors_publication_id_position_key" ON "publication_authors" ("publication_id", "position");

CREATE UNIQUE INDEX "publication_authors_publication_id_staff_id_key" ON "publication_authors" ("publication_id", "staff_id");

CREATE UNIQUE INDEX "research_areas_name_key" ON "research_areas" ("name");

ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "academic_staff" ADD CONSTRAINT "academic_staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "academic_staff" ADD CONSTRAINT "academic_staff_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "qualifications" ADD CONSTRAINT "qualifications_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "publications" ADD CONSTRAINT "publications_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "academic_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "publication_authors" ADD CONSTRAINT "publication_authors_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "publication_authors" ADD CONSTRAINT "publication_authors_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "publication_research_areas" ADD CONSTRAINT "publication_research_areas_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "publication_research_areas" ADD CONSTRAINT "publication_research_areas_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "research_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "staff_research_interests" ADD CONSTRAINT "staff_research_interests_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "staff_research_interests" ADD CONSTRAINT "staff_research_interests_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "research_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "research_embeddings" ADD CONSTRAINT "research_embeddings_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "publication_reviews" ADD CONSTRAINT "publication_reviews_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "publication_reviews" ADD CONSTRAINT "publication_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
