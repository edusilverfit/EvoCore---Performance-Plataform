import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  requireBackupEncryptionKey: vi.fn(),
  defaultRunBackup: vi.fn(),
  sendEmail: vi.fn(),
  createBackupRun: vi.fn(),
  updateBackupRun: vi.fn(),
  updateBackupRunAttempt: vi.fn(),
}));

vi.mock("./backup-crypto", () => ({
  requireBackupEncryptionKey: mocks.requireBackupEncryptionKey,
}));

vi.mock("./automatic-backup.service", () => ({
  AutomaticBackupService: class {
    runBackup = mocks.defaultRunBackup;
  },
}));

vi.mock("../EmailService", () => ({
  EmailService: { send: mocks.sendEmail },
}));

vi.mock("./backup-history.service", () => ({
  createBackupRun: mocks.createBackupRun,
  updateBackupRun: mocks.updateBackupRun,
  updateBackupRunAttempt: mocks.updateBackupRunAttempt,
}));

import { startBackupScheduler } from "./backup-scheduler";

describe("startBackupScheduler", () => {
  beforeEach(() => {
    mocks.requireBackupEncryptionKey.mockReset();
    mocks.requireBackupEncryptionKey.mockReturnValue(undefined);
    mocks.defaultRunBackup.mockReset();
    mocks.defaultRunBackup.mockResolvedValue(undefined);
    mocks.createBackupRun.mockReset();
    mocks.createBackupRun.mockResolvedValue("backup-run-test");
    mocks.updateBackupRun.mockReset();
    mocks.updateBackupRun.mockResolvedValue(undefined);
    mocks.updateBackupRunAttempt.mockReset();
    mocks.updateBackupRunAttempt.mockResolvedValue(undefined);
    mocks.sendEmail.mockReset();
    mocks.sendEmail.mockResolvedValue({ id: "test-email" });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("runs immediately and then once per hour", async () => {
    vi.useFakeTimers();
    const runBackup = vi.fn().mockResolvedValue(undefined);
    const stop = startBackupScheduler(runBackup);
    expect(mocks.requireBackupEncryptionKey).toHaveBeenCalledOnce();
    expect(runBackup).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(runBackup).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does not start when backups are disabled", () => {
    vi.stubEnv("BACKUP_ENABLED", "false");
    const runBackup = vi.fn().mockResolvedValue(undefined);
    const stop = startBackupScheduler(runBackup);
    expect(mocks.requireBackupEncryptionKey).not.toHaveBeenCalled();
    expect(runBackup).not.toHaveBeenCalled();
    expect(() => stop()).not.toThrow();
  });

  it("accepts BACKUP_ENABLED with uppercase FALSE", () => {
    vi.stubEnv("BACKUP_ENABLED", "FALSE");
    const runBackup = vi.fn().mockResolvedValue(undefined);
    startBackupScheduler(runBackup);
    expect(runBackup).not.toHaveBeenCalled();
    expect(mocks.requireBackupEncryptionKey).not.toHaveBeenCalled();
  });

  it("does not start when encryption key validation fails", () => {
    mocks.requireBackupEncryptionKey.mockImplementation(() => {
      throw new Error("Chave de criptografia inválida");
    });
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const runBackup = vi.fn().mockResolvedValue(undefined);
    const stop = startBackupScheduler(runBackup);
    expect(runBackup).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledOnce();
    stop();
  });

  it("uses AutomaticBackupService when no callback is provided", async () => {
    vi.useFakeTimers();
    startBackupScheduler();
    expect(mocks.defaultRunBackup).toHaveBeenCalledOnce();
  });

  it("does not execute another backup while one is running", async () => {
    vi.useFakeTimers();
    let resolveBackup!: () => void;
    const runBackup = vi.fn(() => new Promise<void>((resolve) => {
      resolveBackup = resolve;
    }));
    const stop = startBackupScheduler(runBackup);
    expect(runBackup).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(runBackup).toHaveBeenCalledOnce();
    resolveBackup();
    await vi.advanceTimersByTimeAsync(0);
    stop();
  });

  it("sends one alert after a permanent failure when a recipient is configured", async () => {
    vi.useFakeTimers();
    vi.stubEnv("BACKUP_ALERT_EMAIL", "ops@example.com");
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const runBackup = vi.fn().mockRejectedValue(new Error("invalid server parameter"));
    const stop = startBackupScheduler(runBackup);
    await vi.advanceTimersByTimeAsync(0);
    expect(logError).toHaveBeenCalledOnce();
    expect(mocks.sendEmail).toHaveBeenCalledOnce();
    expect(mocks.sendEmail.mock.calls[0][0]).toMatchObject({
      to: "ops@example.com",
      subject: "[EvoCore] Falha no backup automático",
    });
    stop();
  });

  it("sends an alert only after a transient retry is exhausted", async () => {
    vi.useFakeTimers();
    vi.stubEnv("BACKUP_ALERT_EMAIL", "ops@example.com");
    const logWarn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const runBackup = vi.fn()
      .mockRejectedValueOnce(new Error("pg_dump failed: ECONNRESET"))
      .mockRejectedValueOnce(new Error("pg_dump failed: ECONNRESET"));
    const stop = startBackupScheduler(runBackup);

    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(runBackup).toHaveBeenCalledTimes(2);
    expect(logWarn).toHaveBeenCalledOnce();
    expect(logError).toHaveBeenCalledOnce();
    expect(mocks.sendEmail).toHaveBeenCalledOnce();
    stop();
  });

  it("does not send email when no alert recipient is configured", async () => {
    vi.useFakeTimers();
    const logWarn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const runBackup = vi.fn().mockRejectedValue(new Error("permission denied"));
    const stop = startBackupScheduler(runBackup);
    await vi.advanceTimersByTimeAsync(0);
    expect(logWarn).toHaveBeenCalledOnce();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    stop();
  });

  it("does not let an email delivery failure stop the scheduler", async () => {
    vi.useFakeTimers();
    vi.stubEnv("BACKUP_ALERT_EMAIL", "ops@example.com");
    mocks.sendEmail.mockRejectedValueOnce(new Error("provider unavailable"));
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const runBackup = vi.fn().mockRejectedValue(new Error("permission denied"));
    const stop = startBackupScheduler(runBackup);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.sendEmail).toHaveBeenCalledOnce();
    expect(logError).toHaveBeenCalledTimes(2);
    stop();
  });

  it("retries a transient failure once after a five-second backoff", async () => {
    vi.useFakeTimers();
    const logWarn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logInfo = vi.spyOn(console, "info").mockImplementation(() => {});
    const runBackup = vi.fn()
      .mockRejectedValueOnce(new Error("pg_dump failed: ECONNRESET"))
      .mockResolvedValueOnce({ mediaAssetCount: 2, mediaFilesWritten: 0 });
    const stop = startBackupScheduler(runBackup);

    await vi.advanceTimersByTimeAsync(0);
    expect(runBackup).toHaveBeenCalledOnce();
    expect(logWarn).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(5_000);
    expect(runBackup).toHaveBeenCalledTimes(2);
    expect(logInfo).toHaveBeenCalledOnce();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    stop();
  });

  it("does not retry a permanent failure", async () => {
    vi.useFakeTimers();
    const runBackup = vi.fn().mockRejectedValue(new Error("permission denied"));
    const stop = startBackupScheduler(runBackup);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(runBackup).toHaveBeenCalledOnce();
    stop();
  });

  it("stops scheduled executions when the returned function is called", async () => {
    vi.useFakeTimers();
    const runBackup = vi.fn().mockResolvedValue(undefined);
    const stop = startBackupScheduler(runBackup);
    expect(runBackup).toHaveBeenCalledOnce();
    stop();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(runBackup).toHaveBeenCalledOnce();
  });
});
