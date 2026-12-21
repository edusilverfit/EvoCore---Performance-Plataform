ALTER TABLE "attendance"
ADD COLUMN "gymId" TEXT;

UPDATE "attendance" AS attendance
SET "gymId" = student."gymId"
FROM "students" AS student
WHERE attendance."studentId" = student."id"
  AND attendance."gymId" IS NULL;

ALTER TABLE "attendance"
ADD CONSTRAINT "attendance_gymId_fkey"
FOREIGN KEY ("gymId") REFERENCES "gyms"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "attendance_gymId_checkInAt_idx"
ON "attendance"("gymId", "checkInAt");
