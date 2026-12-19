-- Phase B1: add nullable tenant ownership to operational tables.
-- No backfill is performed here. Existing rows remain unassigned until a verified
-- isolated-data inventory identifies their legacy gym and memberships.
-- Do not make gymId NOT NULL until the backfill and cross-tenant integrity checks pass.

ALTER TABLE "audit_logs" ADD COLUMN "gymId" TEXT;
CREATE INDEX "audit_logs_gymId_idx" ON "audit_logs"("gymId");
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "students" ADD COLUMN "gymId" TEXT;
CREATE INDEX "students_gymId_idx" ON "students"("gymId");
ALTER TABLE "students" ADD CONSTRAINT "students_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "instructors" ADD COLUMN "gymId" TEXT;
CREATE INDEX "instructors_gymId_idx" ON "instructors"("gymId");
ALTER TABLE "instructors" ADD CONSTRAINT "instructors_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "membership_plans" ADD COLUMN "gymId" TEXT;
CREATE INDEX "membership_plans_gymId_idx" ON "membership_plans"("gymId");
ALTER TABLE "membership_plans" ADD CONSTRAINT "membership_plans_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "enrollments" ADD COLUMN "gymId" TEXT;
CREATE INDEX "enrollments_gymId_idx" ON "enrollments"("gymId");
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payments" ADD COLUMN "gymId" TEXT;
CREATE INDEX "payments_gymId_idx" ON "payments"("gymId");
ALTER TABLE "payments" ADD CONSTRAINT "payments_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_checkout_attempts" ADD COLUMN "gymId" TEXT;
CREATE INDEX "payment_checkout_attempts_gymId_idx" ON "payment_checkout_attempts"("gymId");
ALTER TABLE "payment_checkout_attempts" ADD CONSTRAINT "payment_checkout_attempts_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "mercadopago_webhook_events" ADD COLUMN "gymId" TEXT;
CREATE INDEX "mercadopago_webhook_events_gymId_idx" ON "mercadopago_webhook_events"("gymId");
ALTER TABLE "mercadopago_webhook_events" ADD CONSTRAINT "mercadopago_webhook_events_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "attendance" ADD COLUMN "gymId" TEXT;
CREATE INDEX "attendance_gymId_idx" ON "attendance"("gymId");
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "workouts" ADD COLUMN "gymId" TEXT;
CREATE INDEX "workouts_gymId_idx" ON "workouts"("gymId");
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "workout_sessions" ADD COLUMN "gymId" TEXT;
CREATE INDEX "workout_sessions_gymId_idx" ON "workout_sessions"("gymId");
ALTER TABLE "workout_sessions" ADD CONSTRAINT "workout_sessions_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "exercise_library" ADD COLUMN "gymId" TEXT;
CREATE INDEX "exercise_library_gymId_idx" ON "exercise_library"("gymId");
ALTER TABLE "exercise_library" ADD CONSTRAINT "exercise_library_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "exercise_performances" ADD COLUMN "gymId" TEXT;
CREATE INDEX "exercise_performances_gymId_idx" ON "exercise_performances"("gymId");
ALTER TABLE "exercise_performances" ADD CONSTRAINT "exercise_performances_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "physical_assessments" ADD COLUMN "gymId" TEXT;
CREATE INDEX "physical_assessments_gymId_idx" ON "physical_assessments"("gymId");
ALTER TABLE "physical_assessments" ADD CONSTRAINT "physical_assessments_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "assessment_appointments" ADD COLUMN "gymId" TEXT;
CREATE INDEX "assessment_appointments_gymId_idx" ON "assessment_appointments"("gymId");
ALTER TABLE "assessment_appointments" ADD CONSTRAINT "assessment_appointments_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD COLUMN "gymId" TEXT;
CREATE INDEX "notifications_gymId_idx" ON "notifications"("gymId");
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "instructor_registration_requests" ADD COLUMN "gymId" TEXT;
CREATE INDEX "instructor_registration_requests_gymId_idx" ON "instructor_registration_requests"("gymId");
ALTER TABLE "instructor_registration_requests" ADD CONSTRAINT "instructor_registration_requests_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "instructor_invitations" ADD COLUMN "gymId" TEXT;
CREATE INDEX "instructor_invitations_gymId_idx" ON "instructor_invitations"("gymId");
ALTER TABLE "instructor_invitations" ADD CONSTRAINT "instructor_invitations_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

