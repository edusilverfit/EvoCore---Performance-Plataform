ALTER TABLE "attendance"
ADD COLUMN "gymId" TEXT;

-- Preserve legacy rows without a gym assignment as NULL; they remain outside tenant-scoped reads.
UPDATE "attendance" AS attendance
SET "gymId" = student."gymId"
FROM "students" AS student
WHERE attendance."studentId" = student."id"
  AND attendance."gymId" IS NULL;

ALTER TABLE "attendance"
ADD CONSTRAINT "attendance_gymId_fkey"
FOREIGN KEY ("gymId") REFERENCES "Gym"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "attendance_gymId_checkInAt_idx"
ON "attendance"("gymId", "checkInAt");
