-- Phase 07: Academic staff management invitation metadata, normalized staff code uniqueness, and listing indexes
-- Preserves all Phase 00, 04, 05, and 06 migrations and existing fictional development records.

-- CreateEnum
CREATE TYPE "InvitationDeliveryStatus" AS ENUM ('NOT_SENT', 'ACCEPTED', 'FAILED');

-- AlterTable: users (minimal invitation delivery tracking distinct from authentication status)
ALTER TABLE "users"
  ADD COLUMN "invitation_status" "InvitationDeliveryStatus" NOT NULL DEFAULT 'NOT_SENT',
  ADD COLUMN "last_invited_at" TIMESTAMP(3),
  ADD COLUMN "last_invitation_accepted_at" TIMESTAMP(3);

-- Case-insensitive unique institutional staff identifier
CREATE UNIQUE INDEX "academic_staff_staff_code_upper_key"
  ON "academic_staff" (UPPER(BTRIM("staff_code")));

-- Listing and filtering indexes
CREATE INDEX "users_role_status_idx" ON "users" ("role", "status");
CREATE INDEX "academic_staff_academic_rank_idx" ON "academic_staff" ("academic_rank");
CREATE INDEX "academic_staff_last_name_first_name_idx" ON "academic_staff" ("last_name", "first_name");
