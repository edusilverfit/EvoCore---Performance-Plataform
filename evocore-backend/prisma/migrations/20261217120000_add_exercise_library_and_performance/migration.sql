-- Add workout periodization, exercise catalog and performance history.
CREATE TYPE "WorkoutPhase" AS ENUM ('BASE', 'HYPERTROPHY', 'STRENGTH', 'DELOAD', 'CONDITIONING');

ALTER TABLE "workouts"
  ADD COLUMN "goal" TEXT,
  ADD COLUMN "startDate" TIMESTAMP(3),
  ADD COLUMN "endDate" TIMESTAMP(3),
  ADD COLUMN "durationWeeks" INTEGER,
  ADD COLUMN "frequencyPerWeek" INTEGER,
  ADD COLUMN "phase" "WorkoutPhase";

CREATE TABLE "exercise_library" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "muscleGroup" TEXT NOT NULL,
  "equipment" TEXT,
  "description" TEXT,
  "instructions" TEXT,
  "imageUrl" TEXT,
  "videoUrl" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "exercise_library_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "exercise_performances" (
  "id" TEXT NOT NULL,
  "exerciseId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "setsCompleted" INTEGER NOT NULL,
  "repetitionsCompleted" INTEGER NOT NULL,
  "weight" DECIMAL(7,2),
  "perceivedExertion" DECIMAL(3,1),
  "notes" TEXT,
  CONSTRAINT "exercise_performances_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "exercises" ADD COLUMN "libraryItemId" TEXT;

CREATE UNIQUE INDEX "exercise_library_name_key" ON "exercise_library"("name");
CREATE INDEX "exercise_library_muscleGroup_active_idx" ON "exercise_library"("muscleGroup", "active");
CREATE INDEX "exercises_libraryItemId_idx" ON "exercises"("libraryItemId");
CREATE INDEX "exercise_performances_exerciseId_performedAt_idx" ON "exercise_performances"("exerciseId", "performedAt");
CREATE INDEX "exercise_performances_studentId_performedAt_idx" ON "exercise_performances"("studentId", "performedAt");

ALTER TABLE "exercises"
  ADD CONSTRAINT "exercises_libraryItemId_fkey"
  FOREIGN KEY ("libraryItemId") REFERENCES "exercise_library"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "exercise_performances"
  ADD CONSTRAINT "exercise_performances_exerciseId_fkey"
  FOREIGN KEY ("exerciseId") REFERENCES "exercises"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "exercise_performances"
  ADD CONSTRAINT "exercise_performances_studentId_fkey"
  FOREIGN KEY ("studentId") REFERENCES "students"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
