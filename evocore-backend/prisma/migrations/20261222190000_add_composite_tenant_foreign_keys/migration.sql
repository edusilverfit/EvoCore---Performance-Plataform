-- Add declarative tenant-aware foreign keys for relationships whose child
-- rows already carry gymId. NOT VALID preserves legacy rows for a controlled
-- preflight/remediation, while PostgreSQL enforces the constraints for new
-- writes immediately. Do not VALIDATE until the preflight is reviewed.
--
-- The referenced unique indexes are deliberately non-partial. PostgreSQL
-- requires a unique key matching the referenced column list.

CREATE UNIQUE INDEX "students_id_gymId_key"
  ON "students" ("id", "gymId");
CREATE UNIQUE INDEX "membership_plans_id_gymId_key"
  ON "membership_plans" ("id", "gymId");
CREATE UNIQUE INDEX "enrollments_id_studentId_gymId_key"
  ON "enrollments" ("id", "studentId", "gymId");

ALTER TABLE "enrollments"
  ADD CONSTRAINT "enrollments_student_gym_fkey"
  FOREIGN KEY ("studentId", "gymId")
  REFERENCES "students" ("id", "gymId")
  ON UPDATE RESTRICT ON DELETE RESTRICT
  NOT VALID;

ALTER TABLE "enrollments"
  ADD CONSTRAINT "enrollments_plan_gym_fkey"
  FOREIGN KEY ("planId", "gymId")
  REFERENCES "membership_plans" ("id", "gymId")
  ON UPDATE RESTRICT ON DELETE RESTRICT
  NOT VALID;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_student_gym_fkey"
  FOREIGN KEY ("studentId", "gymId")
  REFERENCES "students" ("id", "gymId")
  ON UPDATE RESTRICT ON DELETE RESTRICT
  NOT VALID;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_enrollment_student_gym_fkey"
  FOREIGN KEY ("enrollmentId", "studentId", "gymId")
  REFERENCES "enrollments" ("id", "studentId", "gymId")
  ON UPDATE RESTRICT ON DELETE RESTRICT
  NOT VALID;

ALTER TABLE "attendance"
  ADD CONSTRAINT "attendance_student_gym_fkey"
  FOREIGN KEY ("studentId", "gymId")
  REFERENCES "students" ("id", "gymId")
  ON UPDATE RESTRICT ON DELETE RESTRICT
  NOT VALID;

-- Composite FKs use MATCH SIMPLE by default: a NULL gymId would bypass them.
-- Reject NULL tenant keys on new/changed child rows while leaving untouched
-- legacy rows available for the read-only preflight and controlled cleanup.
CREATE OR REPLACE FUNCTION require_evocore_child_gym_id()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."gymId" IS NULL THEN
    RAISE EXCEPTION 'gymId is required for tenant-scoped records'
      USING ERRCODE = '23502', COLUMN = 'gymId';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "enrollments_require_gym_id"
  BEFORE INSERT OR UPDATE OF "studentId", "planId", "gymId" ON "enrollments"
  FOR EACH ROW EXECUTE FUNCTION require_evocore_child_gym_id();

CREATE TRIGGER "payments_require_gym_id"
  BEFORE INSERT OR UPDATE OF "studentId", "enrollmentId", "gymId" ON "payments"
  FOR EACH ROW EXECUTE FUNCTION require_evocore_child_gym_id();

CREATE TRIGGER "attendance_require_gym_id"
  BEFORE INSERT OR UPDATE OF "studentId", "gymId" ON "attendance"
  FOR EACH ROW EXECUTE FUNCTION require_evocore_child_gym_id();
