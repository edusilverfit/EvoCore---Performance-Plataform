import { generateRecurringPaymentsService } from "./recurring-payment.service";

const BILLING_RECONCILIATION_INTERVAL_MS = 24 * 60 * 60 * 1000;

export function startRecurringBillingScheduler(
  reconcile: () => Promise<unknown> = () =>
    generateRecurringPaymentsService()
): () => void {
  if (process.env.RECURRING_BILLING_ENABLED?.toLowerCase() === "false") {
    console.info("[billing] Recurring billing scheduler disabled.");
    return () => {};
  }

  let running = false;

  const run = async () => {
    if (running) return;
    running = true;

    try {
      const result = await reconcile();
      console.info("[billing] Recurring installment reconciliation completed.", result);
    } catch (error) {
      console.error("[billing] Recurring installment reconciliation failed.", error);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void run();
  }, BILLING_RECONCILIATION_INTERVAL_MS);

  timer.unref?.();
  void run();

  return () => clearInterval(timer);
}
