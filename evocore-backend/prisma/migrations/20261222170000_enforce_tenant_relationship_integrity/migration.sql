-- Enforce tenant ownership at the database boundary. Existing legacy rows are
-- left untouched; all subsequent inserts/updates must preserve tenant links.
CREATE OR REPLACE FUNCTION enforce_evocore_tenant_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  related_gym_id TEXT;
  related_student_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'enrollments' THEN
    SELECT "gymId" INTO related_gym_id FROM "students" WHERE id = NEW."studentId";
    IF related_gym_id IS DISTINCT FROM NEW."gymId" THEN
      RAISE EXCEPTION 'Enrollment student belongs to a different gym'
        USING ERRCODE = '23514', CONSTRAINT = 'enrollments_student_gym_consistency';
    END IF;
    SELECT "gymId" INTO related_gym_id FROM "membership_plans" WHERE id = NEW."planId";
    IF related_gym_id IS DISTINCT FROM NEW."gymId" THEN
      RAISE EXCEPTION 'Enrollment plan belongs to a different gym'
        USING ERRCODE = '23514', CONSTRAINT = 'enrollments_plan_gym_consistency';
    END IF;
  ELSIF TG_TABLE_NAME = 'payments' THEN
    SELECT "gymId" INTO related_gym_id FROM "students" WHERE id = NEW."studentId";
    IF related_gym_id IS DISTINCT FROM NEW."gymId" THEN
      RAISE EXCEPTION 'Payment student belongs to a different gym'
        USING ERRCODE = '23514', CONSTRAINT = 'payments_student_gym_consistency';
    END IF;
    IF NEW."enrollmentId" IS NOT NULL THEN
      SELECT "gymId", "studentId" INTO related_gym_id, related_student_id
      FROM "enrollments" WHERE id = NEW."enrollmentId";
      IF related_gym_id IS DISTINCT FROM NEW."gymId" OR related_student_id IS DISTINCT FROM NEW."studentId" THEN
        RAISE EXCEPTION 'Payment enrollment/student tenant relationship is inconsistent'
          USING ERRCODE = '23514', CONSTRAINT = 'payments_enrollment_gym_consistency';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'attendance' THEN
    SELECT "gymId" INTO related_gym_id FROM "students" WHERE id = NEW."studentId";
    IF related_gym_id IS DISTINCT FROM NEW."gymId" THEN
      RAISE EXCEPTION 'Attendance student belongs to a different gym'
        USING ERRCODE = '23514', CONSTRAINT = 'attendance_student_gym_consistency';
    END IF;
  ELSIF TG_TABLE_NAME IN ('workouts', 'physical_assessments', 'assessment_appointments') THEN
    -- A pair of NULL tenant IDs is not evidence of shared ownership.
    -- Fail closed for all new relationship writes involving unassigned legacy rows.
    PERFORM 1
    FROM "instructors" i
    JOIN "students" s ON s.id = NEW."studentId"
    WHERE i.id = NEW."instructorId"
      AND s."gymId" IS NOT NULL
      AND i."gymId" IS NOT NULL
      AND i."gymId" = s."gymId";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Student and instructor must belong to the same assigned gym'
        USING ERRCODE = '23514', CONSTRAINT = 'student_instructor_gym_consistency';
    END IF;
  ELSIF TG_TABLE_NAME = 'workout_sessions' THEN
    -- Require a tenant-assigned student and an exact workout/student pairing.
    PERFORM 1
    FROM "workouts" w
    JOIN "students" s ON s.id = w."studentId"
    WHERE w.id = NEW."workoutId"
      AND w."studentId" = NEW."studentId"
      AND s."gymId" IS NOT NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Workout session must reference the workout student in an assigned gym'
        USING ERRCODE = '23514', CONSTRAINT = 'workout_sessions_student_consistency';
    END IF;
  ELSIF TG_TABLE_NAME = 'exercise_performances' THEN
    -- Exercise ownership flows through exercise -> workout -> student.
    PERFORM 1
    FROM "exercises" e
    JOIN "workouts" w ON w.id = e."workoutId"
    JOIN "students" s ON s.id = w."studentId"
    WHERE e.id = NEW."exerciseId"
      AND w."studentId" = NEW."studentId"
      AND s."gymId" IS NOT NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Exercise performance must match the workout student in an assigned gym'
        USING ERRCODE = '23514', CONSTRAINT = 'exercise_performances_student_consistency';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "enrollments_tenant_integrity"
BEFORE INSERT OR UPDATE OF "studentId", "planId", "gymId" ON "enrollments"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "payments_tenant_integrity"
BEFORE INSERT OR UPDATE OF "studentId", "enrollmentId", "gymId" ON "payments"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "attendance_tenant_integrity"
BEFORE INSERT OR UPDATE OF "studentId", "gymId" ON "attendance"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "workouts_tenant_integrity"
BEFORE INSERT OR UPDATE OF "studentId", "instructorId" ON "workouts"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "physical_assessments_tenant_integrity"
BEFORE INSERT OR UPDATE OF "studentId", "instructorId" ON "physical_assessments"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "assessment_appointments_tenant_integrity"
BEFORE INSERT OR UPDATE OF "studentId", "instructorId" ON "assessment_appointments"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "workout_sessions_tenant_integrity"
BEFORE INSERT OR UPDATE OF "workoutId", "studentId" ON "workout_sessions"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();

CREATE TRIGGER "exercise_performances_tenant_integrity"
BEFORE INSERT OR UPDATE OF "exerciseId", "studentId" ON "exercise_performances"
FOR EACH ROW EXECUTE FUNCTION enforce_evocore_tenant_integrity();
