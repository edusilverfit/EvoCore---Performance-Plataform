import { describe, expect, it } from "vitest";
import { getCalendarDate, getZonedDayRange, dateKey, addCalendarDays } from "./gym-timezone";

describe("gym timezone calendar utilities", () => {
  it("uses the gym's local date instead of the UTC date near midnight", () => {
    const now = new Date("2026-12-22T02:30:00.000Z"); // 23:30 in Sao Paulo on Dec 21
    expect(dateKey(getCalendarDate(now, "America/Sao_Paulo"))).toBe("2026-12-21");
    const range = getZonedDayRange(now, "America/Sao_Paulo");
    expect(range.gte.toISOString()).toBe("2026-12-21T03:00:00.000Z");
    expect(range.lt.toISOString()).toBe("2026-12-22T03:00:00.000Z");
  });

  it("uses calendar-day arithmetic across month boundaries", () => {
    expect(dateKey(addCalendarDays({ year: 2026, month: 1, day: 1 }, -1))).toBe("2025-12-31");
  });

  it("uses the correct DST-aware duration for a local day", () => {
    const now = new Date("2026-03-08T16:00:00.000Z");
    const range = getZonedDayRange(now, "America/New_York");
    expect(range.lt.getTime() - range.gte.getTime()).toBe(23 * 60 * 60 * 1000);
  });

  it("rejects invalid IANA timezones", () => {
    expect(() => getZonedDayRange(new Date(), "Not/A_Timezone")).toThrow();
  });
});
