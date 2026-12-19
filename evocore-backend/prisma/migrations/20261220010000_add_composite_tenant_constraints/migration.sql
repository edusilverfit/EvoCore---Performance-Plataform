-- Phase B2.1: enforce same-tenant references for enrollment and payment flows.
-- gymId remains nullable during the legacy-data transition. PostgreSQL's default
-- MATCH SIMPLE behavior intentionally skips composite checks while gymId is NULL.
-- No backfill, NOT NULL, or production data changes are performed here.

CREATE UNIQUE INDEX "students_id_gymId_key"
  ON "students"("id", "gymId");
CREATE UNIQUE INDEX "membership_plans_id_gymId_key"
  ON "membership_plans"("id", "gymId");
CREATE UNIQUE INDEX "enrollments_id_gymId_key"
  ON "enrollments"("id", "gymId");
CREATE UNIQUE INDEX "payments_id_gymId_key"
  ON "payments"("id", "gymId");

-- Enrollment must reference a student and plan from its own gym.
ALTER TABLE "enrollments"
  ADD CONSTRAINT "enrollments_studentId_gymId_fkey"
  FOREIGN KEY ("studentId", "gymId")
  REFERENCES "students"("id", "gymId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "enrollments"
  ADD CONSTRAINT "enrollments_planId_gymId_fkey"
  FOREIGN KEY ("planId", "gymId")
  REFERENCES "membership_plans"("id", "gymId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Payment must reference a student and (when present) an enrollment
-- from the same gym.
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_studentId_gymId_fkey"
  FOREIGN KEY ("studentId", "gymId")
  REFERENCES "students"("id", "gymId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_enrollmentId_gymId_fkey"
  FOREIGN KEY ("enrollmentId", "gymId")
  REFERENCES "enrollments"("id", "gymId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Checkout attempts inherit tenant ownership from the payment.
ALTER TABLE "payment_checkout_attempts"
  ADD CONSTRAINT "payment_checkout_attempts_paymentId_gymId_fkey"
  FOREIGN KEY ("paymentId", "gymId")
  REFERENCES "payments"("id", "gymId")
  ON DELETE CASCADE ON UPDATE CASCADE;
