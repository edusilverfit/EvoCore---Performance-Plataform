ALTER TABLE "workouts" ADD COLUMN "split" TEXT;

CREATE TYPE "WorkoutSessionStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "workout_sessions" (
  "id" TEXT NOT NULL,
  "workoutId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "status" "WorkoutSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "prescriptionSnapshot" JSONB NOT NULL,
  "results" JSONB,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "workout_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "workout_sessions_studentId_scheduledAt_status_idx"
  ON "workout_sessions"("studentId", "scheduledAt", "status");
CREATE INDEX "workout_sessions_workoutId_scheduledAt_idx"
  ON "workout_sessions"("workoutId", "scheduledAt");

ALTER TABLE "workout_sessions"
  ADD CONSTRAINT "workout_sessions_workoutId_fkey"
  FOREIGN KEY ("workoutId") REFERENCES "workouts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "workout_sessions"
  ADD CONSTRAINT "workout_sessions_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
