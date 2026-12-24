import { expect, it, vi } from "vitest";

import { filterTransactions, groupByDate, NO_FILTER, toCsv } from "@/core/lib/history";
import { buildLedger, netOverTime, summarize } from "@/core/lib/money";
import { describeTransaction, directionOf } from "@/core/lib/moneyText";
import { formatAmount } from "@/core/utils/amount.util";
import { lineTicks } from "@/core/utils/chart.util";
import { datesIn } from "@/core/utils/date.util";
import { newId } from "@/core/utils/id.util";
import { category, moneyAccount, moneyData, person, transaction } from "./moneyHelpers";

const accounts = [
  moneyAccount("Bank", { openingBalance: 1000 }),
  moneyAccount("Wallet", { currency: "USD", type: "wallet" }),
];
const names = {
  accounts: new Map(accounts.map((item) => [item.id, item])),
  people: new Map([["Ram", person("Ram")]]),
  categories: new Map([["Food", category("Food")]]),
};
const load = transaction("load", {
  type: "contra",
  date: "2026-12-20",
  amount: 1350,
  toAccountId: "Wallet",
  toAmount: 1000,
  price: 13500,
  charge: 20,
  chargeFrom: "account",
  categoryId: null,
});
const dinner = transaction("dinner", { note: "Dinner, with Sita", personId: null });
const loan = transaction("loan", { type: "give", personId: "Ram", categoryId: null, amount: 300 });
const all = [dinner, loan, load];
const find = (filter: object) => filterTransactions(all, { ...NO_FILTER, ...filter }, names).map(({ id }) => id);

it("finds transactions by words, both sides of a contra, person, type and period", () => {
  expect(find({})).toEqual(["dinner", "loan", "load"]);
  expect(find({ search: "food DINNER" })).toEqual(["dinner"]);
  expect(find({ search: "ram" })).toEqual(["loan"]);
  expect(find({ accountId: "Wallet" })).toEqual(["load"]);
  expect(find({ personId: "Ram", type: "give" })).toEqual(["loan"]);
  expect(find({ period: { from: "2026-12-01", to: "2026-12-20" } })).toEqual(["load"]);
});

it("groups a sorted list by date", () => {
  expect(groupByDate(all).map(({ date, items }) => [date, items.length])).toEqual([
    ["2026-12-25", 2],
    ["2026-12-20", 1],
  ]);
});

it("writes a CSV that a spreadsheet can't run as a formula", () => {
  const evil = transaction("evil", { note: '=HYPERLINK("http://x")' });
  const lines = toCsv([load, dinner, evil], names, () => "2083-09-10").split("\r\n");
  expect(lines[1]).toBe(
    "2083-09-10,2026-12-20,contra,Bank,1350,NPR,Wallet,10.00,USD,135.00,20,Bank,,,",
  );
  expect(lines[2]).toContain('"Dinner, with Sita"');
  expect(lines[3]).toContain(`"'=HYPERLINK(""http://x"")"`);
});

it("names a transaction from the side it is seen from", () => {
  expect(describeTransaction(load, names).title).toBe("Bank to Wallet");
  expect(describeTransaction(load, names, "Bank").title).toBe("To Wallet");
  expect(describeTransaction(load, names, "Wallet").title).toBe("From Bank");
  expect(describeTransaction(loan, names, "Ram").title).toBe("Gave from Bank");
});

it("knows which way money went, and that a contra only moves it", () => {
  const back = transaction("back", { type: "correction", amount: -5, categoryId: null });
  expect([dinner, loan, load, back].map(directionOf)).toEqual(["out", "out", null, "out"]);
  expect(directionOf({ type: "take", amount: 5 })).toBe("in");
  expect([formatAmount(-1200, "NPR"), formatAmount(-1599, "USD")]).toEqual(["(Rs 1,200)", "($ 15.99)"]);
});

it("follows the net rupees: a loan keeps them, a load with its charge and an expense lower them", () => {
  const ledger = buildLedger(moneyData({ accounts, people: [person("Ram")], transactions: all }));
  const points = netOverTime(ledger, { from: "2026-12-19", to: "2026-12-25" });
  expect(points).toHaveLength(7);
  expect(points.map(({ net }) => net)).toEqual([1000, -370, -370, -370, -370, -370, -470]);
});

it("adds up what was lent and collected, apart from income and expense", () => {
  const back = transaction("back", { type: "take", personId: "Ram", categoryId: null, amount: 100 });
  const ledger = buildLedger(moneyData({ accounts, people: [person("Ram")], transactions: [...all, back] }));
  expect(summarize(ledger, { from: null, to: null })).toMatchObject({
    flows: { NPR: { given: 300, taken: 100, out: 100, in: 0 }, USD: { given: 0, taken: 0 } },
    expense: 100,
    income: 0,
  });
});

it("gives every load its own rate", () => {
  const second = { ...load, id: "second", price: 14100, amount: 1410, createdAt: 2 };
  expect([load, second].map((item) => describeTransaction(item, names).place)).toEqual([
    "Rs 135.00 per dollar",
    "Rs 141.00 per dollar",
  ]);
  const ledger = buildLedger(moneyData({ accounts, transactions: [load, second] }));
  expect(ledger.accounts.get("Wallet")).toMatchObject({ balance: 2000, value: 1350 + 20 + 1410 + 20 });
});

it("has round values around a line", () => {
  for (const values of [[980, 1000, 880], [0, 0], [-500, 200], [100000, 100000], [123456, 350000]]) {
    const ticks = lineTicks(values);
    expect(ticks[0]).toBeGreaterThanOrEqual(Math.max(...values));
    expect(ticks.at(-1)).toBeLessThanOrEqual(Math.min(...values));
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(6);
  }
});

it("lists the days of a range", () => {
  expect(datesIn({ from: "2026-12-30", to: "2027-01-02" })).toEqual([
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
  ]);
});

it("makes ids where crypto.randomUUID does not exist, such as on a plain http address", () => {
  vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
  const ids = Array.from({ length: 50 }, newId);
  vi.unstubAllGlobals();
  expect(new Set(ids).size).toBe(50);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
