ALTER TABLE "instructor_registration_requests"
ADD COLUMN "gymId" TEXT;

ALTER TABLE "instructor_registration_requests"
ADD CONSTRAINT "instructor_registration_requests_gymId_fkey"
FOREIGN KEY ("gymId") REFERENCES "Gym"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "instructor_registration_requests_gymId_status_createdAt_idx"
ON "instructor_registration_requests"("gymId", "status", "createdAt");
