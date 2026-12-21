import { Router } from "express";
import { prisma } from "../lib/prisma";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { getBackupHealthState } from "../services/backup/backup-health-state";

const operationsRoutes = Router();
const MAX_BACKUP_RUN_DURATION_MS = 2 * 60 * 60 * 1000;

operationsRoutes.get("/health", authMiddleware, authorize(["ADMIN"]), async (_req, res) => {
  let databaseStatus: "available" | "unavailable" = "available";

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    databaseStatus = "unavailable";
  }

  const variables = process.env;
  const memoryBackup = getBackupHealthState();
  let latestRun: any = null;
  let latestSuccess: any = null;
  let latestFailure: any = null;
  try {
    [latestRun, latestSuccess, latestFailure] = await Promise.all([
      prisma.backupRun.findFirst({ orderBy: { startedAt: "desc" } }),
      prisma.backupRun.findFirst({ where: { status: "SUCCEEDED" }, orderBy: { startedAt: "desc" } }),
      prisma.backupRun.findFirst({ where: { status: "FAILED" }, orderBy: { startedAt: "desc" } }),
    ]);
  } catch {
    // The database health check below reports database availability; the in-memory state remains a fallback.
  }
  const latestRunStartedAt = latestRun?.startedAt?.getTime?.() ?? null;
  const latestRunIsStale = latestRun?.status === "RUNNING" &&
    latestRunStartedAt !== null &&
    Date.now() - latestRunStartedAt > MAX_BACKUP_RUN_DURATION_MS;
  const backup = {
    ...memoryBackup,
    status: latestRunIsStale
      ? "failed"
      : latestRun
        ? latestRun.status.toLowerCase()
        : memoryBackup.status,
    lastStartedAt: latestRun?.startedAt?.toISOString?.() ?? memoryBackup.lastStartedAt,
    lastFinishedAt: latestRun?.finishedAt?.toISOString?.() ?? memoryBackup.lastFinishedAt,
    lastSuccessAt: latestSuccess?.finishedAt?.toISOString?.() ?? memoryBackup.lastSuccessAt,
    lastFailureAt: latestFailure?.finishedAt?.toISOString?.() ?? memoryBackup.lastFailureAt,
    durationMs: latestRun?.durationMs ?? memoryBackup.durationMs,
    attempt: latestRun?.attemptCount ?? memoryBackup.attempt,
  };
  const remoteStorageConfigured = Boolean(
    variables.AWS_ENDPOINT_URL_S3 &&
    variables.AWS_REGION &&
    variables.AWS_ACCESS_KEY_ID &&
    variables.AWS_SECRET_ACCESS_KEY &&
    variables.BACKUP_S3_BUCKET
  );

  const lastSuccessTime = backup.lastSuccessAt ? new Date(backup.lastSuccessAt).getTime() : null;
  const backupIsStale = lastSuccessTime === null
    ? backup.status !== "running"
    : Date.now() - lastSuccessTime > 24 * 60 * 60 * 1000 && backup.status !== "running";
  const status =
    databaseStatus === "unavailable" ||
    !backup.schedulerEnabled ||
    backup.status === "failed" ||
    backupIsStale
      ? "degraded"
      : "operational";

  res.status(200).json({
    success: true,
    data: {
      status,
      checkedAt: new Date().toISOString(),
      database: { status: databaseStatus },
      backup: {
        ...backup,
        encryptionConfigured: Boolean(variables.BACKUP_ENCRYPTION_KEY),
        remoteStorageConfigured,
        alertEmailConfigured: Boolean(variables.BACKUP_ALERT_EMAIL?.trim()),
      },
      notes: [
        "O histórico persistido permanece disponível após reinicializações; o estado de execução atual também é mantido em memória.",
        "A disponibilidade do armazenamento remoto indica apenas que as variáveis necessárias estão configuradas; não representa um teste ativo de upload.",
        ...(latestRunIsStale ? ["Uma execução de backup permaneceu em andamento por mais de duas horas e foi sinalizada como falha presumida."] : []),
      ],
    },
  });
});

export { operationsRoutes };
