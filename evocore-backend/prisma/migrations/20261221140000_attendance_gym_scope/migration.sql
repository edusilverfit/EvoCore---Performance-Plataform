ALTER TABLE "attendance"
ADD COLUMN "gymId" TEXT;

UPDATE "attendance" AS attendance
SET "gym_id" = student."gymId"
FROM "students" AS student
WHERE attendance."studentId" = student."id"
  AND attendance."gym_id" IS NULL;

ALTER TABLE "attendance"
ADD CONSTRAINT "attendance_gymId_fkey"
FOREIGN KEY ("gym_id") REFERENCES "gyms"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "attendance_gymId_checkInAt_idx"
ON "attendance"("gym_id", "checkInAt");
