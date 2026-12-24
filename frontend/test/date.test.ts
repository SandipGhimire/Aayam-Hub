import { NepaliDate } from "nepali-date-library";
import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  calendarWeeks,
  compareMonths,
  fiscalQuarters,
  fiscalYearOf,
  fiscalYearRange,
  formatDate,
  formatEnglishDate,
  formatFiscalYear,
  formatNumericDate,
  formatRange,
  isInRange,
  MAX_DATE,
  MIN_DATE,
  monthOf,
  monthRange,
  pickInRange,
  today,
  toEnglish,
  toNepali,
} from "@/core/utils/date.util";

/** Every month the app can show. */
const allMonths = Array.from({ length: compareMonths(monthOf(MAX_DATE), monthOf(MIN_DATE)) + 1 }, (_, index) =>
  addMonths(monthOf(MIN_DATE), index),
);

describe("Nepali dates", () => {
  it("converts both ways, with months from 1", () => {
    expect(toNepali("2026-12-25")).toEqual({ year: 2083, month: 9, day: 10 });
    expect(toEnglish({ year: 2083, month: 1, day: 1 })).toBe("2026-04-14");
    for (const date of [MIN_DATE, MAX_DATE]) expect(toEnglish(toNepali(date))).toBe(date);
  });

  it("shows dates", () => {
    expect(formatDate("2026-12-25")).toBe("10 Poush 2083");
    expect(formatDate("2026-12-25", true)).toBe("10 Pou");
    expect(formatNumericDate("2026-12-25")).toBe("2083-09-10");
    expect(formatEnglishDate("2026-12-25")).toBe("25 Dec 2026");
    expect(formatRange({ from: "2026-12-25", to: "2026-12-25" })).toBe("10 Poush 2083");
    expect(formatRange({ from: "2026-12-25", to: "2026-12-26" })).toBe("10 Poush 2083 to 11 Poush 2083");
  });

  it("starts the day at midnight in Nepal", () => {
    expect(today(Date.parse("2026-12-25T18:14:59Z"))).toBe("2026-12-25");
    expect(today(Date.parse("2026-12-25T18:15:00Z"))).toBe("2026-12-26");
  });

  it("goes over the end of a month and a year", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addMonths({ year: 2083, month: 12 }, 1)).toEqual({ year: 2084, month: 1 });
    expect(addMonths({ year: 2083, month: 1 }, -1)).toEqual({ year: 2082, month: 12 });
    expect(addMonths({ year: 2083, month: 9 }, -24)).toEqual({ year: 2081, month: 9 });
  });
});

describe("months and fiscal years", () => {
  it("has months that follow each other without a gap", () => {
    for (const month of allMonths) {
      const { from, to } = monthRange(month);
      expect(toNepali(from)).toEqual({ ...month, day: 1 });
      expect(monthRange(addMonths(month, 1)).from).toBe(addDays(to, 1));
    }
  });

  it("starts a fiscal year on 1 Shrawan", () => {
    const { from, to } = fiscalYearRange(2083);
    expect([formatDate(from), formatNumericDate(to).slice(0, 7)]).toEqual(["1 Shrawan 2083", "2084-03"]);
    expect([fiscalYearOf(from), fiscalYearOf(addDays(from, -1))]).toEqual([2083, 2082]);
    expect([fiscalYearOf(to), fiscalYearOf(addDays(to, 1))]).toEqual([2083, 2084]);
    expect([formatFiscalYear(2083), formatFiscalYear(2099)]).toEqual(["2083/84", "2099/00"]);
  });

  it("has the same quarters as the library", () => {
    const quarters = fiscalQuarters(2083);
    const numeric = (date: NepaliDate) => date.format("YYYY-MM-DD");
    quarters.forEach(({ from, to }, index) => {
      const { start, end } = NepaliDate.getFiscalYearQuarter(index + 1, 2083);
      expect([formatNumericDate(from), formatNumericDate(to)]).toEqual([numeric(start), numeric(end)]);
    });
    expect({ from: quarters[0]?.from, to: quarters[3]?.to }).toEqual(fiscalYearRange(2083));
  });
});

describe("the calendar", () => {
  it("puts every day of every month under its weekday, once", () => {
    for (const month of allMonths) {
      const weeks = calendarWeeks(month);
      expect(weeks.map((week) => week.length)).toEqual([7, 7, 7, 7, 7, 7]);
      const { from, to } = monthRange(month);
      const dates = weeks.flat().flatMap((day) => (day ? [day.date] : []));
      expect([dates[0], dates.at(-1), new Set(dates).size]).toEqual([from, to, dates.length]);
      for (const week of weeks) {
        week.forEach((day, weekday) => {
          if (day) expect(new Date(`${day.date}T00:00:00Z`).getUTCDay()).toBe(weekday);
        });
      }
    }
  });

  it("agrees with the conversion on every day of a year", () => {
    for (let month = 1; month <= 12; month++) {
      for (const day of calendarWeeks({ year: 2083, month }).flat()) {
        if (day) expect(toNepali(day.date)).toEqual({ year: 2083, month, day: day.day });
      }
    }
  });

  it("picks a range in either order, and starts again with the third tap", () => {
    const first = pickInRange({ from: null, to: null }, "2026-12-10");
    expect(first).toEqual({ from: "2026-12-10", to: null });
    expect(pickInRange(first, "2026-12-15")).toEqual({ from: "2026-12-10", to: "2026-12-15" });
    expect(pickInRange(first, "2026-12-05")).toEqual({ from: "2026-12-05", to: "2026-12-10" });
    expect(pickInRange(first, "2026-12-10")).toEqual({ from: "2026-12-10", to: "2026-12-10" });
    const full = { from: "2026-12-10", to: "2026-12-15" };
    expect(pickInRange(full, "2026-12-12")).toEqual({ from: "2026-12-12", to: null });
  });

  it("includes both ends of a range, and an open end matches everything", () => {
    const range = { from: "2026-12-10", to: "2026-12-15" };
    const dates = ["2026-12-09", "2026-12-10", "2026-12-15", "2026-12-16"];
    expect(dates.map((date) => isInRange(date, range))).toEqual([false, true, true, false]);
    expect(dates.every((date) => isInRange(date, { from: null, to: null }))).toBe(true);
  });
});
