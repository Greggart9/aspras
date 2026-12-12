-- Phase 00–10 Product Alignment: Comprehensive Academic Staff Profiling extensions.
-- Additive migration preserving all existing staff records, visibility settings,
-- qualifications, research interests, and publications.

-- 1. New enumerations for structured experience and achievements
CREATE TYPE "ExperienceCategory" AS ENUM ('ACADEMIC', 'PROFESSIONAL');
CREATE TYPE "AchievementCategory" AS ENUM ('AWARD', 'RECOGNITION', 'CERTIFICATION', 'MEMBERSHIP', 'HONOR', 'OTHER');

-- 2. Extend academic_staff with optional specializations, teaching interests,
--    professional website, and privacy-controlled office location
ALTER TABLE "academic_staff"
  ADD COLUMN IF NOT EXISTS "specializations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "teaching_interests" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "website_url" TEXT,
  ADD COLUMN IF NOT EXISTS "office_location" TEXT,
  ADD COLUMN IF NOT EXISTS "public_office_location" BOOLEAN NOT NULL DEFAULT false;

-- 3. Courses taught (self-reported teaching metadata enriching staff profiles)
CREATE TABLE IF NOT EXISTS "courses_taught" (
  "id" TEXT NOT NULL,
  "staff_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "code" TEXT,
  "level" TEXT,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "courses_taught_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "courses_taught_staff_id_fkey"
    FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "courses_taught_title_check" CHECK (length(btrim("title")) > 0)
);

CREATE INDEX IF NOT EXISTS "courses_taught_staff_id_idx" ON "courses_taught"("staff_id");

-- 4. Academic and professional experience
CREATE TABLE IF NOT EXISTS "staff_experiences" (
  "id" TEXT NOT NULL,
  "staff_id" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "institution" TEXT NOT NULL,
  "category" "ExperienceCategory" NOT NULL DEFAULT 'ACADEMIC',
  "start_year" INTEGER NOT NULL,
  "end_year" INTEGER,
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "staff_experiences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_experiences_staff_id_fkey"
    FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "staff_experiences_year_range_check"
    CHECK ("start_year" >= 1950 AND "start_year" <= 2100 AND ("end_year" IS NULL OR ("end_year" >= "start_year" AND "end_year" <= 2100))),
  CONSTRAINT "staff_experiences_current_end_year_check"
    CHECK (NOT "is_current" OR "end_year" IS NULL)
);

CREATE INDEX IF NOT EXISTS "staff_experiences_staff_id_is_current_start_year_idx"
  ON "staff_experiences"("staff_id", "is_current", "start_year");

-- 5. Professional achievements (awards, certifications, memberships, honors)
CREATE TABLE IF NOT EXISTS "staff_achievements" (
  "id" TEXT NOT NULL,
  "staff_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "issuer" TEXT NOT NULL,
  "category" "AchievementCategory" NOT NULL DEFAULT 'AWARD',
  "year" INTEGER,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "staff_achievements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_achievements_staff_id_fkey"
    FOREIGN KEY ("staff_id") REFERENCES "academic_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "staff_achievements_year_check"
    CHECK ("year" IS NULL OR ("year" >= 1950 AND "year" <= 2100))
);

CREATE INDEX IF NOT EXISTS "staff_achievements_staff_id_year_idx"
  ON "staff_achievements"("staff_id", "year");
