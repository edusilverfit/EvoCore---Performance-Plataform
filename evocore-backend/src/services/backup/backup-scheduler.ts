import { AutomaticBackupService } from "./automatic-backup.service";
import { requireBackupEncryptionKey } from "./backup-crypto";

const BACKUP_INTERVAL_MS = 60 * 60 * 1000;
const RETRY_DELAY_MS = 5_000;
const MAX_RETRIES = 1;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isTransientBackupError(error: unknown): boolean {
  const message = errorMessage(error);
  return /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|socket hang up|connection terminated unexpectedly|server closed the connection|too many connections|HTTP 429|HTTP 5\d\d|temporarily unavailable|TLS connection/i.test(message);
}

function logBackupEvent(
  level: "info" | "error" | "warn",
  event: string,
  details: Record<string, unknown>
): void {
  const payload = JSON.stringify({
    timestamp: new Date().toISOString(),
    component: "automatic-backup",
    event,
    ...details,
  });
  const logger = level === "error" ? console.error : level === "warn" ? console.warn : console.info;
  logger(payload);
}

export function startBackupScheduler(
  runBackup: () => Promise<unknown> = () =>
    new AutomaticBackupService().runBackup()
): () => void {
  if (process.env.BACKUP_ENABLED?.toLowerCase() === "false") {
    return () => {};
  }

  try {
    requireBackupEncryptionKey();
  } catch (error) {
    logBackupEvent("error", "scheduler_disabled", {
      reason: errorMessage(error),
    });
    return () => {};
  }

  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    const startedAt = Date.now();
    let attempt = 0;

    try {
      while (true) {
        attempt += 1;
        try {
          const result = await runBackup();
          logBackupEvent("info", "backup_succeeded", {
            durationMs: Date.now() - startedAt,
            attempt,
            ...(result && typeof result === "object"
              ? {
                  mediaAssetCount: (result as { mediaAssetCount?: number }).mediaAssetCount,
                  mediaFilesWritten: (result as { mediaFilesWritten?: number }).mediaFilesWritten,
                }
              : {}),
          });
          break;
        } catch (error) {
          const retryable = isTransientBackupError(error) && attempt <= MAX_RETRIES;
          logBackupEvent(retryable ? "warn" : "error", retryable ? "backup_retry_scheduled" : "backup_failed", {
            durationMs: Date.now() - startedAt,
            attempt,
            retryable,
            error: errorMessage(error).slice(0, 1000),
          });
          if (!retryable) break;
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
      }
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void run();
  }, BACKUP_INTERVAL_MS);
  timer.unref?.();
  void run();

  return () => clearInterval(timer);
}
