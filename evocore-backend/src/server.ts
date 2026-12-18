import "dotenv/config";
import { app } from "./app";
import { startBackupScheduler } from "./services/backup/backup-scheduler";
import { startRecurringBillingScheduler } from "./services/payment/recurring-billing.scheduler";

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(
    
    `Servidor iniciado na porta ${PORT}!`
  );
  startBackupScheduler();
  startRecurringBillingScheduler();
});