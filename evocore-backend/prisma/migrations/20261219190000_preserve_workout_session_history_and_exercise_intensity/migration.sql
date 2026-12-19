ALTER TABLE "exercises"
  ADD COLUMN "intensity" TEXT,
  ADD COLUMN "difficulty" TEXT;

ALTER TABLE "workout_sessions"
  DROP CONSTRAINT "workout_sessions_workoutId_fkey",
  DROP CONSTRAINT "workout_sessions_studentId_fkey";

ALTER TABLE "workout_sessions"
  ADD CONSTRAINT "workout_sessions_workoutId_fkey"
  FOREIGN KEY ("workoutId") REFERENCES "workouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "workout_sessions_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
