CREATE TYPE "BackupRunStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

CREATE TABLE "backup_runs" (
  "id" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "status" "BackupRunStatus" NOT NULL DEFAULT 'RUNNING',
  "attemptCount" INTEGER NOT NULL DEFAULT 1,
  "durationMs" INTEGER,
  "errorSummary" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "backup_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "backup_runs_attemptCount_check" CHECK ("attemptCount" > 0),
  CONSTRAINT "backup_runs_durationMs_check" CHECK ("durationMs" IS NULL OR "durationMs" >= 0)
);

CREATE INDEX "backup_runs_startedAt_idx" ON "backup_runs"("startedAt");
CREATE INDEX "backup_runs_status_startedAt_idx" ON "backup_runs"("status", "startedAt");
