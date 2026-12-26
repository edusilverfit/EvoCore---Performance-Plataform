import { afterEach, describe, expect, it, vi } from "vitest";
import { startRecurringBillingScheduler } from "./recurring-billing.scheduler";

vi.mock("./recurring-payment.service", () => ({
  generateRecurringPaymentsService: vi.fn(),
}));


describe("startRecurringBillingScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("reconciles immediately and prevents overlapping executions", async () => {
    vi.useFakeTimers();

    let finish!: () => void;
    const reconcile = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );

    const stop = startRecurringBillingScheduler(reconcile);

    expect(reconcile).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(reconcile).toHaveBeenCalledOnce();

    finish();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);

    expect(reconcile).toHaveBeenCalledTimes(2);
    stop();
    finish();
  });

  it("does not start when recurring billing is disabled", () => {
    vi.stubEnv("RECURRING_BILLING_ENABLED", "false");
    const reconcile = vi.fn().mockResolvedValue({ paymentsCreated: 0 });

    const stop = startRecurringBillingScheduler(reconcile);

    expect(reconcile).not.toHaveBeenCalled();
    expect(() => stop()).not.toThrow();
  });
});
