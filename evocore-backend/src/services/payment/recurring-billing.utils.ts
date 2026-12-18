/**
 * Adds calendar months while clamping to the last valid day of the target
 * month (for example, January 31 -> February 28/29 -> March 31).
 * UTC arithmetic keeps billing dates stable across server time zones and DST.
 */
export function addMonthsPreservingMonthEnd(date: Date, months: number): Date {
  if (!Number.isInteger(months) || months < 0) {
    throw new RangeError("months must be a non-negative integer");
  }

  const targetMonthIndex = date.getUTCMonth() + months;
  const targetYear =
    date.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const targetDay = Math.min(date.getUTCDate(), lastDayOfTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      targetDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds()
    )
  );
}
