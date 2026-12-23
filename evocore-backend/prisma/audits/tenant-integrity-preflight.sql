-- READ-ONLY tenant-integrity preflight for existing EvoCore data.
-- Run against a production-like PostgreSQL snapshot before applying tenant
-- integrity migrations. This script performs SELECTs only; it never repairs data.
-- Review every returned row manually. NULL gymId values are reported explicitly.

WITH violations AS (
  SELECT 'students'::text AS record_type, s.id AS record_id,
         s."gymId" AS record_gym_id, NULL::text AS related_record_id,
         NULL::text AS related_gym_id, 'student_without_gym'::text AS issue
  FROM students s
  WHERE s."gymId" IS NULL

  UNION ALL
  SELECT 'instructors', i.id, i."gymId", NULL, NULL, 'instructor_without_gym'
  FROM instructors i
  WHERE i."gymId" IS NULL

  UNION ALL
  SELECT 'membership_plans', mp.id, mp."gymId", NULL, NULL, 'membership_plan_without_gym'
  FROM membership_plans mp
  WHERE mp."gymId" IS NULL

  UNION ALL
  SELECT 'enrollments', e.id, e."gymId", e."studentId", s."gymId",
         CASE
           WHEN e."gymId" IS NULL THEN 'enrollment_without_gym'
           WHEN s.id IS NULL THEN 'enrollment_student_missing'
           WHEN s."gymId" IS DISTINCT FROM e."gymId" THEN 'enrollment_student_gym_mismatch'
           ELSE 'enrollment_plan_gym_mismatch'
         END
  FROM enrollments e
  LEFT JOIN students s ON s.id = e."studentId"
  LEFT JOIN membership_plans mp ON mp.id = e."planId"
  WHERE e."gymId" IS NULL OR s.id IS NULL
     OR s."gymId" IS DISTINCT FROM e."gymId"
     OR mp.id IS NULL OR mp."gymId" IS DISTINCT FROM e."gymId"

  UNION ALL
  SELECT 'payments', p.id, p."gymId", p."studentId", s."gymId",
         CASE
           WHEN p."gymId" IS NULL THEN 'payment_without_gym'
           WHEN s.id IS NULL THEN 'payment_student_missing'
           WHEN s."gymId" IS DISTINCT FROM p."gymId" THEN 'payment_student_gym_mismatch'
           ELSE 'payment_enrollment_mismatch'
         END
  FROM payments p
  LEFT JOIN students s ON s.id = p."studentId"
  LEFT JOIN enrollments e ON e.id = p."enrollmentId"
  WHERE p."gymId" IS NULL OR s.id IS NULL
     OR s."gymId" IS DISTINCT FROM p."gymId"
     OR (p."enrollmentId" IS NOT NULL AND
         (e.id IS NULL OR e."gymId" IS DISTINCT FROM p."gymId"
          OR e."studentId" IS DISTINCT FROM p."studentId"))

  UNION ALL
  SELECT 'attendance', a.id, a."gymId", a."studentId", s."gymId",
         CASE WHEN a."gymId" IS NULL THEN 'attendance_without_gym'
              WHEN s.id IS NULL THEN 'attendance_student_missing'
              ELSE 'attendance_student_gym_mismatch' END
  FROM attendance a
  LEFT JOIN students s ON s.id = a."studentId"
  WHERE a."gymId" IS NULL OR s.id IS NULL
     OR s."gymId" IS DISTINCT FROM a."gymId"

  UNION ALL
  SELECT 'workouts', w.id, s."gymId", w."instructorId", i."gymId",
         CASE WHEN s.id IS NULL THEN 'workout_student_missing'
              WHEN i.id IS NULL THEN 'workout_instructor_missing'
              ELSE 'workout_student_instructor_gym_mismatch' END
  FROM workouts w
  LEFT JOIN students s ON s.id = w."studentId"
  LEFT JOIN instructors i ON i.id = w."instructorId"
  WHERE s.id IS NULL OR i.id IS NULL
     OR s."gymId" IS NULL OR i."gymId" IS NULL
     OR s."gymId" IS DISTINCT FROM i."gymId"

  UNION ALL
  SELECT 'physical_assessments', pa.id, s."gymId", pa."instructorId", i."gymId",
         CASE WHEN s.id IS NULL THEN 'assessment_student_missing'
              WHEN i.id IS NULL THEN 'assessment_instructor_missing'
              ELSE 'assessment_student_instructor_gym_mismatch' END
  FROM physical_assessments pa
  LEFT JOIN students s ON s.id = pa."studentId"
  LEFT JOIN instructors i ON i.id = pa."instructorId"
  WHERE s.id IS NULL OR i.id IS NULL
     OR s."gymId" IS NULL OR i."gymId" IS NULL
     OR s."gymId" IS DISTINCT FROM i."gymId"

  UNION ALL
  SELECT 'assessment_appointments', aa.id, s."gymId", aa."instructorId", i."gymId",
         CASE WHEN s.id IS NULL THEN 'appointment_student_missing'
              WHEN i.id IS NULL THEN 'appointment_instructor_missing'
              ELSE 'appointment_student_instructor_gym_mismatch' END
  FROM assessment_appointments aa
  LEFT JOIN students s ON s.id = aa."studentId"
  LEFT JOIN instructors i ON i.id = aa."instructorId"
  WHERE s.id IS NULL OR i.id IS NULL
     OR s."gymId" IS NULL OR i."gymId" IS NULL
     OR s."gymId" IS DISTINCT FROM i."gymId"

  UNION ALL
  SELECT 'workout_sessions', ws.id, s."gymId", ws."workoutId", w."studentId",
         CASE WHEN s.id IS NULL THEN 'workout_session_student_missing'
              WHEN w.id IS NULL THEN 'workout_session_workout_missing'
              ELSE 'workout_session_student_workout_mismatch' END
  FROM workout_sessions ws
  LEFT JOIN students s ON s.id = ws."studentId"
  LEFT JOIN workouts w ON w.id = ws."workoutId"
  WHERE s.id IS NULL OR w.id IS NULL OR s."gymId" IS NULL
     OR w."studentId" IS DISTINCT FROM ws."studentId"

  UNION ALL
  SELECT 'exercise_performances', ep.id, s."gymId", ep."exerciseId", w."studentId",
         CASE WHEN s.id IS NULL THEN 'performance_student_missing'
              WHEN w.id IS NULL THEN 'performance_workout_missing'
              ELSE 'performance_student_workout_mismatch' END
  FROM exercise_performances ep
  LEFT JOIN students s ON s.id = ep."studentId"
  LEFT JOIN exercises ex ON ex.id = ep."exerciseId"
  LEFT JOIN workouts w ON w.id = ex."workoutId"
  WHERE s.id IS NULL OR w.id IS NULL OR s."gymId" IS NULL
     OR w."studentId" IS DISTINCT FROM ep."studentId"
)
SELECT record_type, record_id, record_gym_id, related_record_id,
       related_gym_id, issue
FROM violations
ORDER BY record_type, issue, record_id;

-- Compact issue counts. An empty result above and zero counts below indicate
-- no violations detected by these checks, not proof of complete tenant safety.
WITH violations AS (
  SELECT 'students_without_gym' AS issue FROM students WHERE "gymId" IS NULL
  UNION ALL SELECT 'instructors_without_gym' FROM instructors WHERE "gymId" IS NULL
  UNION ALL SELECT 'membership_plans_without_gym' FROM membership_plans WHERE "gymId" IS NULL
  UNION ALL SELECT 'enrollments_without_gym_or_bad_links' FROM enrollments e
    LEFT JOIN students s ON s.id=e."studentId"
    LEFT JOIN membership_plans mp ON mp.id=e."planId"
    WHERE e."gymId" IS NULL OR s.id IS NULL OR mp.id IS NULL
       OR s."gymId" IS DISTINCT FROM e."gymId"
       OR mp."gymId" IS DISTINCT FROM e."gymId"
  UNION ALL SELECT 'payments_without_gym_or_bad_links' FROM payments p
    LEFT JOIN students s ON s.id=p."studentId"
    LEFT JOIN enrollments e ON e.id=p."enrollmentId"
    WHERE p."gymId" IS NULL OR s.id IS NULL OR s."gymId" IS DISTINCT FROM p."gymId"
       OR (p."enrollmentId" IS NOT NULL AND
          (e.id IS NULL OR e."gymId" IS DISTINCT FROM p."gymId"
           OR e."studentId" IS DISTINCT FROM p."studentId"))
  UNION ALL SELECT 'attendance_without_gym_or_bad_student' FROM attendance a
    LEFT JOIN students s ON s.id=a."studentId"
    WHERE a."gymId" IS NULL OR s.id IS NULL OR s."gymId" IS DISTINCT FROM a."gymId"
  UNION ALL SELECT 'workouts_cross_gym_or_missing_parent' FROM workouts w
    LEFT JOIN students s ON s.id=w."studentId"
    LEFT JOIN instructors i ON i.id=w."instructorId"
    WHERE s.id IS NULL OR i.id IS NULL OR s."gymId" IS NULL OR i."gymId" IS NULL
       OR s."gymId" IS DISTINCT FROM i."gymId"
  UNION ALL SELECT 'physical_assessments_cross_gym_or_missing_parent' FROM physical_assessments pa
    LEFT JOIN students s ON s.id=pa."studentId"
    LEFT JOIN instructors i ON i.id=pa."instructorId"
    WHERE s.id IS NULL OR i.id IS NULL OR s."gymId" IS NULL OR i."gymId" IS NULL
       OR s."gymId" IS DISTINCT FROM i."gymId"
  UNION ALL SELECT 'assessment_appointments_cross_gym_or_missing_parent' FROM assessment_appointments aa
    LEFT JOIN students s ON s.id=aa."studentId"
    LEFT JOIN instructors i ON i.id=aa."instructorId"
    WHERE s.id IS NULL OR i.id IS NULL OR s."gymId" IS NULL OR i."gymId" IS NULL
       OR s."gymId" IS DISTINCT FROM i."gymId"
  UNION ALL SELECT 'workout_sessions_student_workout_mismatch' FROM workout_sessions ws
    LEFT JOIN workouts w ON w.id=ws."workoutId"
    LEFT JOIN students s ON s.id=ws."studentId"
    WHERE w.id IS NULL OR s.id IS NULL OR s."gymId" IS NULL
       OR w."studentId" IS DISTINCT FROM ws."studentId"
  UNION ALL SELECT 'exercise_performances_student_workout_mismatch' FROM exercise_performances ep
    LEFT JOIN exercises ex ON ex.id=ep."exerciseId"
    LEFT JOIN workouts w ON w.id=ex."workoutId"
    LEFT JOIN students s ON s.id=ep."studentId"
    WHERE w.id IS NULL OR s.id IS NULL OR s."gymId" IS NULL
       OR w."studentId" IS DISTINCT FROM ep."studentId"
)
SELECT issue, COUNT(*)::bigint AS affected_rows
FROM violations
GROUP BY issue
ORDER BY issue;
