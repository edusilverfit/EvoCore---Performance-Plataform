import { AutomaticBackupService } from "./automatic-backup.service";
import { requireBackupEncryptionKey } from "./backup-crypto";

const BACKUP_INTERVAL_MS = 60 * 60 * 1000;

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
    console.error("[backup] Automatic backups disabled:", error);
    return () => {};
  }

  let running = false;
  const run = async () => {
    if (running) return;
    running = true;

    try {
      await runBackup();
      console.info("[backup] Automatic backup completed.");
    } catch (error) {
      console.error("[backup] Automatic backup failed:", error);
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
