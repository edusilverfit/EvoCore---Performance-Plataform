-- Multi-tenant foundation. Columns remain nullable during the compatibility phase;
-- a later migration will backfill legacy ownership and enforce NOT NULL constraints.
ALTER TABLE "Gym" ADD COLUMN "slug" TEXT;

CREATE UNIQUE INDEX "Gym_slug_key" ON "Gym"("slug");

ALTER TABLE "students" ADD COLUMN "gymId" TEXT;
ALTER TABLE "instructors" ADD COLUMN "gymId" TEXT;
ALTER TABLE "membership_plans" ADD COLUMN "gymId" TEXT;
ALTER TABLE "enrollments" ADD COLUMN "gymId" TEXT;
ALTER TABLE "payments" ADD COLUMN "gymId" TEXT;

CREATE INDEX "students_gymId_idx" ON "students"("gymId");
CREATE INDEX "instructors_gymId_idx" ON "instructors"("gymId");
CREATE INDEX "membership_plans_gymId_idx" ON "membership_plans"("gymId");
CREATE INDEX "enrollments_gymId_idx" ON "enrollments"("gymId");
CREATE INDEX "payments_gymId_idx" ON "payments"("gymId");

ALTER TABLE "students"
  ADD CONSTRAINT "students_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "instructors"
  ADD CONSTRAINT "instructors_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "membership_plans"
  ADD CONSTRAINT "membership_plans_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enrollments"
  ADD CONSTRAINT "enrollments_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
