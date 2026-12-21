import { AutomaticBackupService } from "./automatic-backup.service";
import { requireBackupEncryptionKey } from "./backup-crypto";
import { EmailService } from "../EmailService";
import { createBackupRun, updateBackupRun, updateBackupRunAttempt } from "./backup-history.service";
import {
  recordBackupFailed,
  recordBackupStarted,
  recordBackupSucceeded,
  setBackupSchedulerEnabled,
} from "./backup-health-state";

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

async function sendBackupFailureAlert(error: unknown, attempt: number): Promise<void> {
  const recipient = process.env.BACKUP_ALERT_EMAIL?.trim();
  if (!recipient) {
    logBackupEvent("warn", "backup_alert_skipped", {
      reason: "BACKUP_ALERT_EMAIL is not configured",
    });
    return;
  }

  const occurredAt = new Date().toISOString();
  const summary = errorMessage(error).slice(0, 500);
  try {
    await EmailService.send({
      to: recipient,
      subject: "[EvoCore] Falha no backup automático",
      text: [
        "O backup automático do EvoCore falhou após esgotar as tentativas configuradas.",
        `Horário: ${occurredAt}`,
        `Tentativas: ${attempt}`,
        `Resumo: ${summary}`,
        "Verifique os logs do serviço de produção na Railway.",
      ].join("\n"),
      html: `<h2>Falha no backup automático do EvoCore</h2><p>O backup falhou após esgotar as tentativas configuradas.</p><p><strong>Horário:</strong> ${occurredAt}<br/><strong>Tentativas:</strong> ${attempt}</p><p><strong>Resumo:</strong> ${summary.replace(/[&<>"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[character] ?? character))}</p><p>Verifique os logs do serviço de produção na Railway.</p>`,
    });
    logBackupEvent("info", "backup_alert_sent", { attempt });
  } catch (alertError) {
    logBackupEvent("error", "backup_alert_failed", {
      attempt,
      error: errorMessage(alertError).slice(0, 500),
    });
  }
}

export function startBackupScheduler(
  runBackup: () => Promise<unknown> = () => new AutomaticBackupService().runBackup()
): () => void {
  if (process.env.BACKUP_ENABLED?.toLowerCase() === "false") {
    setBackupSchedulerEnabled(false);
    return () => {};
  }

  try {
    requireBackupEncryptionKey();
  } catch (error) {
    setBackupSchedulerEnabled(false);
    logBackupEvent("error", "scheduler_disabled", { reason: errorMessage(error) });
    return () => {};
  }

  setBackupSchedulerEnabled(true);
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    const startedAt = Date.now();
    let attempt = 0;
    let finalError: unknown;
    const persistedRunPromise = createBackupRun();

    try {
      while (true) {
        attempt += 1;
        recordBackupStarted(attempt);
        void persistedRunPromise.then((id) => updateBackupRunAttempt(id, attempt));
        try {
          const result = await runBackup();
          const durationMs = Date.now() - startedAt;
          recordBackupSucceeded(durationMs);
          const persistedRunId = await persistedRunPromise;\n          await updateBackupRun(persistedRunId, "SUCCEEDED", { attemptCount: attempt, durationMs });
          logBackupEvent("info", "backup_succeeded", {
            durationMs,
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
          finalError = error;
          const retryable = isTransientBackupError(error) && attempt <= MAX_RETRIES;
          logBackupEvent(retryable ? "warn" : "error", retryable ? "backup_retry_scheduled" : "backup_failed", {
            durationMs: Date.now() - startedAt,
            attempt,
            retryable,
            error: errorMessage(error).slice(0, 1000),
          });
          if (!retryable) {
            const durationMs = Date.now() - startedAt;
            recordBackupFailed(durationMs);
            const persistedRunId = await persistedRunPromise;\n            await updateBackupRun(persistedRunId, "FAILED", { attemptCount: attempt, durationMs, error });
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
      }

      if (finalError !== undefined) {
        await sendBackupFailureAlert(finalError, attempt);
      }
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => { void run(); }, BACKUP_INTERVAL_MS);
  timer.unref?.();
  void run();

  return () => clearInterval(timer);
}
