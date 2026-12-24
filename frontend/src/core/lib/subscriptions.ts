import type { FieldErrors } from "@/core/types/app/api.type";
import type { Currency, CycleUnit, MoneySubscription } from "@/core/types/money/money.type";
import { addDays, addEnglishMonths, daysBetween, MAX_DATE } from "@/core/utils/date.util";

export interface Cycle {
  cycleCount: number;
  cycleUnit: CycleUnit;
}

export const CYCLE_UNITS = [
  { value: "day", label: "days" },
  { value: "week", label: "weeks" },
  { value: "month", label: "months" },
  { value: "year", label: "years" },
] as const;

/** The usual ones, for a list to choose from. */
export const CYCLES: readonly Cycle[] = [
  { cycleCount: 1, cycleUnit: "week" },
  { cycleCount: 1, cycleUnit: "month" },
  { cycleCount: 3, cycleUnit: "month" },
  { cycleCount: 6, cycleUnit: "month" },
  { cycleCount: 1, cycleUnit: "year" },
];

const SINGLE = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };

/** "Monthly" or "Every 3 months" */
export const cycleText = ({ cycleCount, cycleUnit }: Cycle) =>
  cycleCount === 1 ? SINGLE[cycleUnit] : `Every ${cycleCount} ${cycleUnit}s`;

export const DEFAULT_REMIND_DAYS = 3;
const REMIND_DAYS = [0, 1, 2, DEFAULT_REMIND_DAYS, 5, 7, 10, 14, 30];

const remindText = (days: number) => (days === 0 ? "On the day" : days === 1 ? "1 day before" : `${days} days before`);

/** Choices for when a reminder starts. `current` is included when it is an unusual one. */
export const remindOptions = (current: number) =>
  [...new Set([...REMIND_DAYS, current])].sort((a, b) => a - b).map((value) => ({ value, label: remindText(value) }));

/** One cycle after a date. Months and years are English ones, as companies count them. */
export function addCycle(date: string, { cycleCount, cycleUnit }: Cycle): string {
  const next =
    cycleUnit === "day" || cycleUnit === "week"
      ? addDays(date, cycleCount * (cycleUnit === "week" ? 7 : 1))
      : addEnglishMonths(date, cycleCount * (cycleUnit === "year" ? 12 : 1));
  return next > MAX_DATE ? MAX_DATE : next;
}

/**
 * The renewal after one that is paid on a day. It counts from the planned date, so paying late or early does not
 * move it. After a long break that would already be over, so it then counts from the payment.
 */
export function nextRenewal(renewDate: string, paidOn: string, cycle: Cycle): string {
  const next = addCycle(renewDate, cycle);
  return next > paidOn ? next : addCycle(paidOn, cycle);
}

/** "Renews in 3 days" */
export function renewText({ renewDate }: Pick<MoneySubscription, "renewDate">, now: string): string {
  const days = daysBetween(now, renewDate);
  if (days === 0) return "Renews today";
  if (days === 1) return "Renews tomorrow";
  if (days === -1) return "Was due yesterday";
  return days > 0 ? `Renews in ${days} days` : `Was due ${-days} days ago`;
}

/** Active ones whose reminder has started, the most urgent first. */
export const needingReminder = (subscriptions: MoneySubscription[], now: string) =>
  byRenewal(subscriptions.filter(({ archived, alertDate }) => !archived && alertDate <= now));

export const byRenewal = (subscriptions: MoneySubscription[]) =>
  [...subscriptions].sort((a, b) => (a.renewDate === b.renewDate ? a.name.localeCompare(b.name) : a.renewDate < b.renewDate ? -1 : 1));

const CYCLES_PER_YEAR = { day: 365, week: 52, month: 12, year: 1 };

/** What active subscriptions cost in a year, per currency. A rate would be a guess, so they are not added up. */
export function yearlyCosts(subscriptions: MoneySubscription[]): { currency: Currency; amount: number }[] {
  return (["NPR", "USD"] as const).flatMap((currency) => {
    const amount = subscriptions
      .filter((item) => !item.archived && item.currency === currency)
      .reduce((sum, item) => sum + (item.amount * CYCLES_PER_YEAR[item.cycleUnit]) / item.cycleCount, 0);
    return amount > 0 ? [{ currency, amount: Math.round(amount) }] : [];
  });
}

/** The part of the forms about when. */
export interface Schedule {
  cycleCount: string;
  cycleUnit: CycleUnit;
  renewDate: string;
  remindDays: number;
  /** A day the user chose for the reminder, instead of the number of days before. */
  ownAlertDate: string | null;
}

/** `null` while the number is not usable. */
export function readCycle({ cycleCount, cycleUnit }: Pick<Schedule, "cycleCount" | "cycleUnit">): Cycle | null {
  const count = /^\d{1,3}$/.test(cycleCount.trim()) ? Number(cycleCount) : 0;
  return count > 0 ? { cycleCount: count, cycleUnit } : null;
}

export const alertDateOf = ({ renewDate, remindDays, ownAlertDate }: Omit<Schedule, "cycleCount" | "cycleUnit">) =>
  ownAlertDate ?? addDays(renewDate, -remindDays);

type ScheduleFields = Pick<MoneySubscription, "cycleCount" | "cycleUnit" | "renewDate" | "remindDays" | "alertDate">;

export function readSchedule(schedule: Schedule): { fields?: ScheduleFields; errors: FieldErrors } {
  const { renewDate, remindDays } = schedule;
  const cycle = readCycle(schedule);
  const alertDate = alertDateOf(schedule);
  const errors: FieldErrors = {};
  if (!cycle) errors.cycleCount = ["Enter a number from 1 to 999."];
  if (alertDate > renewDate) errors.alertDate = ["Choose a day before the renewal."];
  return cycle && !errors.alertDate ? { fields: { ...cycle, renewDate, remindDays, alertDate }, errors } : { errors };
}

/** For the forms. A reminder that is not on its usual day was chosen by the user. */
export function scheduleOf({ cycleCount, cycleUnit, renewDate, remindDays, alertDate }: ScheduleFields): Schedule {
  const isOwn = alertDate !== addDays(renewDate, -remindDays);
  return { cycleCount: String(cycleCount), cycleUnit, renewDate, remindDays, ownAlertDate: isOwn ? alertDate : null };
}
