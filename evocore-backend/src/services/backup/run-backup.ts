import "dotenv/config";
import { AutomaticBackupService } from "./automatic-backup.service";

new AutomaticBackupService()
  .runBackup()
  .then((result) => {
    console.info(
      `Backup completed. Database: ${result.databaseFile}; Cloudinary assets: ${result.mediaAssetCount} (${result.mediaFilesWritten} new or changed).`
    );
  })
  .catch((error: unknown) => {
    console.error("Backup failed:", error);
    process.exitCode = 1;
  });
