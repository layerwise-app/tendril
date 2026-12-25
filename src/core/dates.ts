/**
 * Dates are local calendar days, written `YYYY-MM-DD`. A check belongs to the
 * day on the wall calendar where it was made and is never recomputed from a
 * timestamp, so travel and clock changes can't move it. Arithmetic runs on
 * whole day numbers in UTC, which has no clock changes.
 */
export type Day = string;

const MS = 86_400_000;
const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const toNumber = new Map<Day, number>();
const toDay = new Map<number, Day>();

/** Days since January 1, 1970. */
export function dayNumber(day: Day): number {
  let value = toNumber.get(day);
  if (value === undefined) {
    const match = PATTERN.exec(day);
    if (!match) throw new RangeError(`Not a day: ${day}`);
    value = Date.UTC(+match[1]!, +match[2]! - 1, +match[3]!) / MS;
    toNumber.set(day, value);
  }
  return value;
}

export function dayFrom(number: number): Day {
  let value = toDay.get(number);
  if (value === undefined) {
    value = new Date(number * MS).toISOString().slice(0, 10);
    toDay.set(number, value);
  }
  return value;
}

export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !PATTERN.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export const addDays = (day: Day, count: number): Day =>
  dayFrom(dayNumber(day) + count);

/** 0 is Sunday. January 1, 1970 was a Thursday. */
export const weekdayOf = (number: number): number =>
  (((number + 4) % 7) + 7) % 7;

export const weekStartOf = (number: number, weekStart: number): number =>
  number - ((weekdayOf(number) - weekStart + 7) % 7);

/**
 * The habit day for an instant: the local calendar day, or the one before it
 * when the clock hasn't reached the hour the day ends. Reads the wall clock
 * instead of subtracting hours, so a 23- or 25-hour day gives the right answer.
 */
export function dayAt(now: Date, dayEnd = 0, timeZone?: string): Day {
  let year: number, month: number, date: number, hour: number;
  if (timeZone) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        hourCycle: 'h23'
      })
        .formatToParts(now)
        .map((part) => [part.type, Number(part.value)])
    );
    ({ year, month, day: date, hour } = parts as Record<string, number> as {
      year: number;
      month: number;
      day: number;
      hour: number;
    });
  } else {
    year = now.getFullYear();
    month = now.getMonth() + 1;
    date = now.getDate();
    hour = now.getHours();
  }
  const number = Date.UTC(year, month - 1, date) / MS;
  return dayFrom(hour < dayEnd ? number - 1 : number);
}

/** Milliseconds until the habit day changes, checked at most hourly. */
export function untilNextDay(now: Date, dayEnd: number): number {
  const next = new Date(now);
  next.setHours(dayEnd, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return Math.min(next.getTime() - now.getTime() + 250, 3_600_000);
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    ...options,
    timeZone: 'UTC'
  });
  return (day: Day) => formatter.format(new Date(dayNumber(day) * MS));
};

/** May 14, 2026 */
export const formatDate = format({ month: 'long', day: 'numeric', year: 'numeric' });
/** May 14 */
export const formatMonthDay = format({ month: 'long', day: 'numeric' });
export const formatShort = format({ month: 'short', day: 'numeric' });
/** Thursday */
export const formatWeekday = format({ weekday: 'long' });
export const formatWeekdayShort = format({ weekday: 'short' });
export const formatMonth = format({ month: 'long', year: 'numeric' });
export const formatMonthShort = format({ month: 'short' });

export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
] as const;

export function formatHour(hour: number): string {
  if (hour === 0) return 'Midnight';
  return `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}
