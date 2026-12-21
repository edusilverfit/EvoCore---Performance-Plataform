import { prisma } from "../../lib/prisma";

type PersistedStatus = "RUNNING" | "SUCCEEDED" | "FAILED";

function summarizeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw
    .replace(/(?:postgres(?:ql)?:\/\/|https?:\/\/)[^\s]+/gi, "[redacted-url]")
    .replace(/(password|secret|token|api[_-]?key)=?[^\s,;]*/gi, "$1=[redacted]")
    .slice(0, 500);
}

async function safelyPersist(operation: () => Promise<unknown>): Promise<void> {
  try {
    await operation();
  } catch (error) {
    console.error(JSON.stringify({
      timestamp: new Date().toISOString(),
      component: "backup-history",
      event: "persistence_failed",
      error: (error instanceof Error ? error.message : String(error)).slice(0, 300),
    }));
  }
}

export async function createBackupRun(): Promise<string | null> {
  let id: string | null = null;
  await safelyPersist(async () => {
    const run = await prisma.backupRun.create({ data: { status: "RUNNING" } });
    id = run.id;
  });
  return id;
}

export async function updateBackupRun(
  id: string | null,
  status: Exclude<PersistedStatus, "RUNNING">,
  details: { attemptCount: number; durationMs: number; error?: unknown }
): Promise<void> {
  if (!id) return;
  await safelyPersist(async () => {
    await prisma.backupRun.update({
      where: { id },
      data: {
        status,
        finishedAt: new Date(),
        attemptCount: details.attemptCount,
        durationMs: Math.max(0, Math.floor(details.durationMs)),
        errorSummary: details.error === undefined ? null : summarizeError(details.error),
      },
    });
  });
}

export async function updateBackupRunAttempt(id: string | null, attemptCount: number): Promise<void> {
  if (!id) return;
  await safelyPersist(async () => {
    await prisma.backupRun.update({
      where: { id },
      data: { attemptCount },
    });
  });
}
