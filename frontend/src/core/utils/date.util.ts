import { ADtoBS, BStoAD, NepaliDate, WEEK_EN, WEEK_SHORT_EN } from "nepali-date-library";

/*
 * The only file that uses nepali-date-library. The app stores and compares English dates as text, such as
 * "2026-12-25", and shows Nepali ones. Months start at 1 here. The library starts at 0 when it gets a number.
 */

/** The dates the server accepts. The library's calendar ends a few months later. */
export const MIN_DATE = "1970-01-01";
export const MAX_DATE = "2043-12-31";

const DAY_MS = 24 * 60 * 60 * 1000;
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const MONTHS_IN_YEAR = 12;
/** Shrawan. */
const FISCAL_YEAR_START_MONTH = 4;
const WEEKS_SHOWN = 6;

/** A Nepali month, such as 2083 and 9 for Poush 2083. */
export interface NepaliMonth {
  year: number;
  month: number;
}

export interface NepaliDay extends NepaliMonth {
  day: number;
}

/** Both days are included. */
export interface DateRange {
  from: string;
  to: string;
}

/** A range that is still being chosen, or a filter that is not set. */
export type OpenDateRange = { [Key in keyof DateRange]: string | null };

export interface CalendarDay {
  /** English date. */
  date: string;
  /** Nepali day of the month. */
  day: number;
}

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Today in Nepal, whatever time zone the phone is set to. */
export const today = (now = Date.now()) => toDate(now + NEPAL_OFFSET_MS);

/** How many days after `from` it is. Below zero when it is before. */
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY_MS);

/** The same day some English months later, or the last day of a month that is too short. */
export function addEnglishMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return toDate(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)));
}

export const addDays = (date: string, days: number) => toDate(toTime(date) + days * DAY_MS);

/** 0 is Sunday. */
const weekdayOf = (date: string) => new Date(toTime(date)).getUTCDay();

export function toNepali(date: string): NepaliDay {
  const [year, month, day] = ADtoBS(date).split("-").map(Number) as [number, number, number];
  return { year, month, day };
}

export function toEnglish({ year, month, day }: NepaliDay): string {
  return BStoAD([year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-"));
}

export const monthName = (month: number, short = false) => NepaliDate.getMonthName(month - 1, short);

export const WEEKDAYS: readonly { short: string; long: string }[] = WEEK_SHORT_EN.map((short, index) => ({
  short,
  long: WEEK_EN[index] ?? short,
}));

/** "10 Poush 2083", or "10 Pou" when `short`. */
export function formatDate(date: string, short = false): string {
  const { year, month, day } = toNepali(date);
  return short ? `${day} ${monthName(month, true)}` : `${day} ${monthName(month)} ${year}`;
}

/** "2083-09-10" */
export const formatNumericDate = (date: string) => ADtoBS(date);

const englishFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "25 Dec 2026" */
export const formatEnglishDate = (date: string) => englishFormat.format(toTime(date));

/** "10 Poush 2083 to 15 Poush 2083", or one date when both are the same. */
export const formatRange = ({ from, to }: DateRange) =>
  from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`;

/** Months in the order of time, so that they can be compared and counted. */
const monthIndex = ({ year, month }: NepaliMonth) => year * MONTHS_IN_YEAR + month - 1;

/** Below zero when `a` is earlier than `b`, and otherwise the number of months between them. */
export const compareMonths = (a: NepaliMonth, b: NepaliMonth) => monthIndex(a) - monthIndex(b);

export function addMonths(month: NepaliMonth, count: number): NepaliMonth {
  const index = monthIndex(month) + count;
  return { year: Math.floor(index / MONTHS_IN_YEAR), month: (index % MONTHS_IN_YEAR) + 1 };
}

export function monthOf(date: string): NepaliMonth {
  const { year, month } = toNepali(date);
  return { year, month };
}

/** The first day of one month up to the last day of another. */
const rangeOfMonths = (first: NepaliMonth, last: NepaliMonth): DateRange => ({
  from: toEnglish({ ...first, day: 1 }),
  to: addDays(toEnglish({ ...addMonths(last, 1), day: 1 }), -1),
});

export const monthRange = (month: NepaliMonth) => rangeOfMonths(month, month);

/** The year in which the fiscal year of a date starts: 2083 for Shrawan 2083 to Asar 2084. */
export function fiscalYearOf(date: string): number {
  const { year, month } = toNepali(date);
  return month >= FISCAL_YEAR_START_MONTH ? year : year - 1;
}

/** "2083/84" */
export const formatFiscalYear = (year: number) => `${year}/${String((year + 1) % 100).padStart(2, "0")}`;

export function fiscalYearRange(year: number): DateRange {
  const start = { year, month: FISCAL_YEAR_START_MONTH };
  return rangeOfMonths(start, addMonths(start, 11));
}

/** The four quarters of a fiscal year, from Shrawan. */
export function fiscalQuarters(year: number): DateRange[] {
  return [0, 3, 6, 9].map((offset) => {
    const first = addMonths({ year, month: FISCAL_YEAR_START_MONTH }, offset);
    return rangeOfMonths(first, addMonths(first, 2));
  });
}

export const isInRange = (date: string, { from, to }: OpenDateRange) =>
  (from === null || date >= from) && (to === null || date <= to);

/**
 * The weeks of a month for a calendar, from Sunday. Places outside the month are `null`. There are always six
 * weeks, so that a calendar keeps its height.
 */
export function calendarWeeks({ year, month }: NepaliMonth): (CalendarDay | null)[][] {
  const { days } = NepaliDate.getCalendarDays(year, month - 1).currentMonth;
  const first = toEnglish({ year, month, day: 1 });
  const offset = weekdayOf(first);
  return Array.from({ length: WEEKS_SHOWN }, (_, week) =>
    WEEKDAYS.map((_, weekday) => {
      const index = week * WEEKDAYS.length + weekday - offset;
      const day = days[index];
      return day === undefined ? null : { date: addDays(first, index), day };
    }),
  );
}

/** The range after a day is tapped: the first tap starts a range, and the second ends it, in either order. */
export function pickInRange({ from, to }: OpenDateRange, date: string): OpenDateRange {
  if (from === null || to !== null) return { from: date, to: null };
  return date < from ? { from: date, to: from } : { from, to: date };
}

/** Every day of a range. */
export function datesIn({ from, to }: DateRange): string[] {
  const count = daysBetween(from, to) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, index) => addDays(from, index));
}
