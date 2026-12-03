-- AlterTable
ALTER TABLE "user" ADD COLUMN     "firstActivityTrackedAt" TIMESTAMP(3);

-- Backfill: runners who already have a counting run are already activated, so
-- the dashboard must not fire GA4 `first_activity_synced` for them after the
-- deploy. Use the arrival time of their first counting run.
UPDATE "user" u
SET "firstActivityTrackedAt" = a.first_at
FROM (
    SELECT "userId", MIN("createdAt") AS first_at
    FROM "activities"
    WHERE "countsForLeaderboard" = true
    GROUP BY "userId"
) a
WHERE a."userId" = u."id"
  AND u."firstActivityTrackedAt" IS NULL;
