import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./automatic-backup.service", () => ({
  AutomaticBackupService: class {
    runBackup = vi.fn().mockResolvedValue(undefined);
  },
}));

import { startBackupScheduler } from "./backup-scheduler";

describe("startBackupScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("runs immediately and then once per hour", async () => {
    vi.useFakeTimers();

    vi.stubEnv("BACKUP_ENCRYPTION_KEY", "c".repeat(48));

    const runBackup = vi.fn().mockResolvedValue(undefined);

    const stop = startBackupScheduler(runBackup);

    expect(runBackup).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

    expect(runBackup).toHaveBeenCalledTimes(2);

    stop();
  });

  it("does not start without an encryption key", () => {
    vi.stubEnv("BACKUP_ENCRYPTION_KEY", "");

    const logError = vi.spyOn(console, "error").mockImplementation(() => {});

    const runBackup = vi.fn().mockResolvedValue(undefined);

    startBackupScheduler(runBackup);

    expect(runBackup).not.toHaveBeenCalled();

    expect(logError).toHaveBeenCalledOnce();
  });
});