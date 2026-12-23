-- Prevent later tenant reassignment from invalidating already-linked records.
CREATE OR REPLACE FUNCTION prevent_evocore_tenant_reassignment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'students' THEN
    IF EXISTS (SELECT 1 FROM "enrollments" WHERE "studentId" = OLD.id AND "gymId" IS DISTINCT FROM NEW."gymId")
      OR EXISTS (SELECT 1 FROM "payments" WHERE "studentId" = OLD.id AND "gymId" IS DISTINCT FROM NEW."gymId")
      OR EXISTS (SELECT 1 FROM "attendance" WHERE "studentId" = OLD.id AND "gymId" IS DISTINCT FROM NEW."gymId")
      OR EXISTS (SELECT 1 FROM "workouts" WHERE "studentId" = OLD.id)
      OR EXISTS (SELECT 1 FROM "physical_assessments" WHERE "studentId" = OLD.id)
      OR EXISTS (SELECT 1 FROM "assessment_appointments" WHERE "studentId" = OLD.id) THEN
      RAISE EXCEPTION 'Cannot reassign a student to another gym while tenant-scoped records exist'
        USING ERRCODE = '23514', CONSTRAINT = 'students_gym_reassignment_guard';
    END IF;
  ELSIF TG_TABLE_NAME = 'instructors' THEN
    IF EXISTS (SELECT 1 FROM "workouts" WHERE "instructorId" = OLD.id)
      OR EXISTS (SELECT 1 FROM "physical_assessments" WHERE "instructorId" = OLD.id)
      OR EXISTS (SELECT 1 FROM "assessment_appointments" WHERE "instructorId" = OLD.id) THEN
      RAISE EXCEPTION 'Cannot reassign an instructor to another gym while assigned records exist'
        USING ERRCODE = '23514', CONSTRAINT = 'instructors_gym_reassignment_guard';
    END IF;
  ELSIF TG_TABLE_NAME = 'membership_plans' THEN
    IF EXISTS (SELECT 1 FROM "enrollments" WHERE "planId" = OLD.id) THEN
      RAISE EXCEPTION 'Cannot reassign a membership plan while enrollments exist'
        USING ERRCODE = '23514', CONSTRAINT = 'membership_plans_gym_reassignment_guard';
    END IF;
  ELSIF TG_TABLE_NAME = 'enrollments' THEN
    IF EXISTS (SELECT 1 FROM "payments" WHERE "enrollmentId" = OLD.id AND "gymId" IS DISTINCT FROM NEW."gymId") THEN
      RAISE EXCEPTION 'Cannot reassign an enrollment while linked payments exist'
        USING ERRCODE = '23514', CONSTRAINT = 'enrollments_gym_reassignment_guard';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "students_gym_reassignment_guard"
BEFORE UPDATE OF "gymId" ON "students"
FOR EACH ROW WHEN (OLD."gymId" IS DISTINCT FROM NEW."gymId")
EXECUTE FUNCTION prevent_evocore_tenant_reassignment();

CREATE TRIGGER "instructors_gym_reassignment_guard"
BEFORE UPDATE OF "gymId" ON "instructors"
FOR EACH ROW WHEN (OLD."gymId" IS DISTINCT FROM NEW."gymId")
EXECUTE FUNCTION prevent_evocore_tenant_reassignment();

CREATE TRIGGER "membership_plans_gym_reassignment_guard"
BEFORE UPDATE OF "gymId" ON "membership_plans"
FOR EACH ROW WHEN (OLD."gymId" IS DISTINCT FROM NEW."gymId")
EXECUTE FUNCTION prevent_evocore_tenant_reassignment();

CREATE TRIGGER "enrollments_gym_reassignment_guard"
BEFORE UPDATE OF "gymId" ON "enrollments"
FOR EACH ROW WHEN (OLD."gymId" IS DISTINCT FROM NEW."gymId")
EXECUTE FUNCTION prevent_evocore_tenant_reassignment();
