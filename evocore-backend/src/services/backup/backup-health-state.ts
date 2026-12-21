export type BackupRunStatus = "idle" | "running" | "succeeded" | "failed";

export interface BackupHealthState {
  schedulerEnabled: boolean;
  status: BackupRunStatus;
  lastStartedAt: string | null;
  lastFinishedAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  durationMs: number | null;
  attempt: number | null;
}

const state: BackupHealthState = {
  schedulerEnabled: false,
  status: "idle",
  lastStartedAt: null,
  lastFinishedAt: null,
  lastSuccessAt: null,
  lastFailureAt: null,
  durationMs: null,
  attempt: null,
};

export function setBackupSchedulerEnabled(enabled: boolean): void {
  state.schedulerEnabled = enabled;
}

export function recordBackupStarted(attempt: number): void {
  state.status = "running";
  state.lastStartedAt = new Date().toISOString();
  state.attempt = attempt;
}

export function recordBackupSucceeded(durationMs: number): void {
  const finishedAt = new Date().toISOString();
  state.status = "succeeded";
  state.lastFinishedAt = finishedAt;
  state.lastSuccessAt = finishedAt;
  state.durationMs = durationMs;
}

export function recordBackupFailed(durationMs: number): void {
  const finishedAt = new Date().toISOString();
  state.status = "failed";
  state.lastFinishedAt = finishedAt;
  state.lastFailureAt = finishedAt;
  state.durationMs = durationMs;
}

export function getBackupHealthState(): BackupHealthState {
  return { ...state };
}
