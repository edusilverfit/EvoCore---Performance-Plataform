import { afterEach, describe, expect, it, vi } from "vitest";
import { startRecurringBillingScheduler } from "./recurring-billing.scheduler";

describe("startRecurringBillingScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("reconciles immediately and prevents overlapping executions", async () => {
    vi.useFakeTimers();
    const reconcile = vi.fn<() => Promise<unknown>>();
    let finish: (() => void) | undefined;
    reconcile.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );

    const stop = startRecurringBillingScheduler(reconcile);

    expect(reconcile).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(reconcile).toHaveBeenCalledTimes(1);

    finish?.();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);

    expect(reconcile).toHaveBeenCalledTimes(2);
    stop();
    finish?.();
  });

  it("can be disabled through the environment", async () => {
    vi.stubEnv("RECURRING_BILLING_ENABLED", "false");
    const reconcile = vi.fn().mockResolvedValue({ paymentsCreated: 0 });

    const stop = startRecurringBillingScheduler(reconcile);
    await Promise.resolve();

    expect(reconcile).not.toHaveBeenCalled();
    stop();
  });
});
