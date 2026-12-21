ALTER TABLE "attendance"
ADD COLUMN "gym_id" TEXT;

UPDATE "attendance" AS attendance
SET "gym_id" = student."gymId"
FROM "students" AS student
WHERE attendance."studentId" = student."id"
  AND attendance."gym_id" IS NULL;

ALTER TABLE "attendance"
ADD CONSTRAINT "attendance_gym_id_fkey"
FOREIGN KEY ("gym_id") REFERENCES "gyms"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "attendance_gym_id_check_in_at_idx"
ON "attendance"("gym_id", "checkInAt");
