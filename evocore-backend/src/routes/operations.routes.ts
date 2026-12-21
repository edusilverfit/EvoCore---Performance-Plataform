import { Router } from "express";
import { prisma } from "../lib/prisma";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { getBackupHealthState } from "../services/backup/backup-health-state";

const operationsRoutes = Router();

operationsRoutes.get("/health", authMiddleware, authorize(["ADMIN"]), async (_req, res) => {
  let databaseStatus: "available" | "unavailable" = "available";

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    databaseStatus = "unavailable";
  }

  const variables = process.env;
  const backup = getBackupHealthState();
  const remoteStorageConfigured = Boolean(
    variables.AWS_ENDPOINT_URL_S3 &&
    variables.AWS_REGION &&
    variables.AWS_ACCESS_KEY_ID &&
    variables.AWS_SECRET_ACCESS_KEY &&
    variables.BACKUP_S3_BUCKET
  );

  const status =
    databaseStatus === "unavailable" ||
    (backup.schedulerEnabled && backup.status === "failed")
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
        "O histórico do backup é mantido em memória e começa quando este processo é iniciado.",
        "A disponibilidade do armazenamento remoto indica apenas que as variáveis necessárias estão configuradas; não representa um teste ativo de upload.",
      ],
    },
  });
});

export { operationsRoutes };
