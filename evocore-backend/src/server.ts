import "dotenv/config";
import { app } from "./app";
import { startBackupScheduler } from "./services/backup/backup-scheduler";

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(
    
    `Servidor iniciado na porta ${PORT}!`
  );
  startBackupScheduler();
});