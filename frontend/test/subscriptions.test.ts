import { expect, it } from "vitest";

import {
  addCycle,
  cycleText,
  needingReminder,
  nextRenewal,
  readSchedule,
  renewText,
  scheduleOf,
  yearlyCosts,
} from "@/core/lib/subscriptions";
import { readTransaction } from "@/core/lib/transactionForm";
import { moneyAccount, subscription, transaction } from "./moneyHelpers";

const monthly = { cycleCount: 1, cycleUnit: "month" } as const;
const yearly = { cycleCount: 1, cycleUnit: "year" } as const;

it("counts cycles in the English calendar, and stays inside short months", () => {
  expect(addCycle("2026-12-25", monthly)).toBe("2027-01-25");
  expect(addCycle("2027-01-31", monthly)).toBe("2027-02-28");
  expect(addCycle("2028-02-29", yearly)).toBe("2029-02-28");
  expect(addCycle("2026-11-30", { cycleCount: 3, cycleUnit: "month" })).toBe("2027-02-28");
  expect(addCycle("2026-12-25", { cycleCount: 2, cycleUnit: "week" })).toBe("2027-01-08");
  expect(addCycle("2026-12-25", { cycleCount: 30, cycleUnit: "day" })).toBe("2027-01-24");
  expect(addCycle("2043-06-01", yearly)).toBe("2043-12-31");
});

it("keeps the planned date when paid early or late, and starts again after a long break", () => {
  expect(nextRenewal("2026-12-28", "2026-12-25", monthly)).toBe("2027-01-28");
  expect(nextRenewal("2026-12-20", "2026-12-25", monthly)).toBe("2027-01-20");
  expect(nextRenewal("2026-08-20", "2026-12-25", monthly)).toBe("2027-01-25");
  expect(nextRenewal("2026-12-28", "2026-12-25", yearly)).toBe("2027-12-28");
});

it("reminds from the alert date until renewed or cancelled, the most urgent first", () => {
  const all = [
    subscription("today"),
    subscription("late", { renewDate: "2026-12-20", alertDate: "2026-12-17" }),
    subscription("later", { renewDate: "2027-01-28", alertDate: "2027-01-25" }),
    subscription("own date", { renewDate: "2027-06-01", alertDate: "2026-12-01" }),
    subscription("cancelled", { archived: true }),
  ];
  expect(needingReminder(all, "2026-12-25").map(({ id }) => id)).toEqual(["late", "today", "own date"]);
});

it("says when it renews and how often", () => {
  const texts = ["2026-12-25", "2026-12-26", "2026-12-30", "2026-12-24", "2026-12-20"].map((renewDate) =>
    renewText({ renewDate }, "2026-12-25"),
  );
  expect(texts).toEqual([
    "Renews today",
    "Renews tomorrow",
    "Renews in 5 days",
    "Was due yesterday",
    "Was due 5 days ago",
  ]);
  expect([monthly, yearly, { cycleCount: 3, cycleUnit: "month" } as const].map(cycleText)).toEqual([
    "Monthly",
    "Yearly",
    "Every 3 months",
  ]);
});

it("reads the schedule, with a reminder that follows or that the user chose", () => {
  const start = scheduleOf(subscription("a"));
  expect(start.ownAlertDate).toBeNull();
  expect(readSchedule({ ...start, renewDate: "2027-01-10", remindDays: 7 }).fields).toMatchObject({
    alertDate: "2027-01-03",
    cycleCount: 1,
  });
  expect(readSchedule({ ...start, ownAlertDate: "2026-12-01" }).fields?.alertDate).toBe("2026-12-01");
  expect(scheduleOf(subscription("a", { alertDate: "2026-12-01" })).ownAlertDate).toBe("2026-12-01");
  expect(Object.keys(readSchedule({ ...start, ownAlertDate: "2027-01-01" }).errors)).toEqual(["alertDate"]);
  for (const cycleCount of ["", "0", "1.5", "x", "1000"]) {
    expect(Object.keys(readSchedule({ ...start, cycleCount }).errors)).toEqual(["cycleCount"]);
  }
});

it("adds up what active ones cost in a year, apart per currency", () => {
  const all = [
    subscription("a", { amount: 1500 }),
    subscription("b", { amount: 3000, cycleCount: 3 }),
    subscription("c", { amount: 1599, currency: "USD" }),
    subscription("d", { amount: 9999, archived: true }),
  ];
  expect(yearlyCosts(all)).toEqual([
    { currency: "NPR", amount: 30_000 },
    { currency: "USD", amount: 19_188 },
  ]);
});

it("keeps the subscription when its payment is edited, unless it is no expense any more", () => {
  const form = {
    type: "expense" as const,
    date: "2026-12-25",
    isUnpaid: false,
    personId: "Ram",
    accountId: "Bank",
    amount: "1500",
    toAccountId: "",
    price: "",
    charge: "",
    chargeFrom: "account" as const,
    categoryId: "Food",
    note: "",
  };
  const original = transaction("t", { subscriptionId: "Internet" });
  const sides = { account: moneyAccount("Bank") };
  expect(readTransaction(form, sides, original).input?.subscriptionId).toBe("Internet");
  expect(readTransaction({ ...form, type: "give" }, sides, original).input?.subscriptionId).toBeNull();
  expect(readTransaction(form, sides).input?.subscriptionId).toBeNull();
});
