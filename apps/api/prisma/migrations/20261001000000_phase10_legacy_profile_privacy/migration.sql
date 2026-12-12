DO $$
DECLARE
  private_by_default_since TIMESTAMP;
BEGIN
  -- Use the date Phase 08 was applied to this database, which varies by installation.
  IF to_regclass('"_prisma_migrations"') IS NOT NULL THEN
    -- Match the database time zone used by CURRENT_TIMESTAMP in created_at.
    SELECT MAX("finished_at")::TIMESTAMP
    INTO private_by_default_since
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20260801000000_phase08_academic_profile'
      AND "rolled_back_at" IS NULL;
  END IF;

  -- Older rows could have inherited a public flag. The original schema did not
  -- record the source of that flag, so these profiles require a new opt-in.
  UPDATE "academic_staff"
  SET "is_profile_public" = false,
      "updated_at" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
  WHERE "is_profile_public"
    AND (private_by_default_since IS NULL OR "created_at" <= private_by_default_since);
END $$;
