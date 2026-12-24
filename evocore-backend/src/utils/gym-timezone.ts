import { AppError } from "../errors/AppError";

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

export function getCalendarDate(date: Date, timeZone: string): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

export function dateKey(date: CalendarDate): string {
  return [date.year, String(date.month).padStart(2, "0"), String(date.day).padStart(2, "0")].join("-");
}

export function addCalendarDays(date: CalendarDate, amount: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + amount));
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

/** Convert a wall-clock time in an IANA zone to an absolute instant. */
export function zonedDateTimeToUtc(date: CalendarDate, timeZone: string, hour = 0): Date {
  const target = Date.UTC(date.year, date.month - 1, date.day, hour);
  let guess = target;
  for (let iteration = 0; iteration < 4; iteration++) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const represented = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
    const delta = target - represented;
    guess += delta;
    if (delta === 0) break;
  }
  return new Date(guess);
}

export function getZonedDayRange(now: Date, timeZone: string) {
  try {
    const today = getCalendarDate(now, timeZone);
    const start = zonedDateTimeToUtc(today, timeZone);
    const endExclusive = zonedDateTimeToUtc(addCalendarDays(today, 1), timeZone);
    return { gte: start, lt: endExclusive };
  } catch {
    throw new AppError("Fuso horário inválido configurado para a academia.", 500, "INVALID_GYM_TIMEZONE");
  }
}
