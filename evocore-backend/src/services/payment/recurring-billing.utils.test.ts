import { describe, expect, it } from "vitest";
import { addMonthsPreservingMonthEnd } from "./recurring-billing.utils";

describe("addMonthsPreservingMonthEnd", () => {
  it("clamps January 31 to February's last day and restores month-end in March", () => {
    const start = new Date("2025-01-31T12:34:56.789Z");

    expect(addMonthsPreservingMonthEnd(start, 1).toISOString()).toBe(
      "2025-02-28T12:34:56.789Z"
    );
    expect(addMonthsPreservingMonthEnd(start, 2).toISOString()).toBe(
      "2025-03-31T12:34:56.789Z"
    );
  });

  it("respects leap years", () => {
    const start = new Date("2024-01-31T00:00:00.000Z");

    expect(addMonthsPreservingMonthEnd(start, 1).toISOString()).toBe(
      "2024-02-29T00:00:00.000Z"
    );
  });

  it("rejects negative or fractional month offsets", () => {
    const start = new Date("2025-01-01T00:00:00.000Z");

    expect(() => addMonthsPreservingMonthEnd(start, -1)).toThrow(RangeError);
    expect(() => addMonthsPreservingMonthEnd(start, 1.5)).toThrow(RangeError);
  });
});
