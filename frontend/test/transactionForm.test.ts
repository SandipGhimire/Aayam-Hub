import { describe, expect, it } from "vitest";

import { EMPTY_MONEY, mergeMoney } from "@/core/lib/moneyData";
import { canLoadFrom, readTransaction, type TransactionForm } from "@/core/lib/transactionForm";
import type { Currency, MoneyAccount, MoneyCategory, MoneyTransaction } from "@/core/types/money/money.type";
import { formatCompact, niceMax } from "@/core/utils/chart.util";

const account = (id: string, currency: Currency = "NPR"): MoneyAccount => ({
  id,
  name: id,
  color: "#7ec1f0",
  type: "bank",
  currency,
  openingBalance: 0,
  openingDate: "2026-12-25",
  openingPrice: null,
  archived: false,
  createdAt: 0,
});
const [bank, cash, wallet] = [account("bank"), account("cash"), account("wallet", "USD")];

function read(changes: Partial<TransactionForm>, sides: Parameters<typeof readTransaction>[1], original?: MoneyTransaction) {
  const form: TransactionForm = {
    type: "expense",
    date: "2026-12-25",
    isUnpaid: false,
    personId: "",
    accountId: sides.account?.id ?? "",
    amount: "1,200",
    toAccountId: sides.target?.id ?? "",
    price: "",
    charge: "",
    chargeFrom: "account",
    categoryId: "food",
    note: " Dinner ",
    ...changes,
  };
  return readTransaction(form, sides, original);
}

describe("the entry form", () => {
  it("reads an expense, and leaves out what an expense does not use", () => {
    const { input } = read({ price: "135", charge: "5" }, { account: bank, target: cash });
    expect(input).toEqual({
      type: "expense",
      date: "2026-12-25",
      accountId: "bank",
      amount: 1200,
      toAccountId: null,
      toAmount: null,
      charge: 0,
      chargeFrom: null,
      price: null,
      personId: null,
      subscriptionId: null,
      categoryId: "food",
      note: "Dinner",
    });
  });

  it("needs a price for income in dollars, but not for spending them", () => {
    expect(read({ amount: "15.99" }, { account: wallet }).input).toMatchObject({ amount: 1599, price: null });
    expect(read({ type: "income", amount: "50" }, { account: wallet }).errors).toHaveProperty("price");
    const income = read({ type: "income", amount: "50", price: "136" }, { account: wallet });
    expect(income.input).toMatchObject({ amount: 5000, price: 13_600 });
  });

  it("loads dollars: typed in dollars, with the rupees worked out", () => {
    const load = { type: "contra", amount: "100", price: "135", charge: "200" } as const;
    expect(read(load, { account: bank, target: wallet }).input).toMatchObject({
      amount: 13_500,
      toAmount: 10_000,
      price: 13_500,
      charge: 200,
      chargeFrom: "account",
      categoryId: null,
    });
    const fromWallet = { ...load, charge: "1.50", chargeFrom: "toAccount" } as const;
    expect(read(fromWallet, { account: bank, target: wallet }).input).toMatchObject({ charge: 150, toAmount: 10_000 });
  });

  it("loads dollars from a bank, never from cash", () => {
    expect([bank, { ...cash, type: "cash" as const }, wallet].map(canLoadFrom)).toEqual([true, false, true]);
  });

  it("changes dollars back to rupees", () => {
    const { input } = read({ type: "contra", amount: "50", price: "138" }, { account: wallet, target: bank });
    expect(input).toMatchObject({ amount: 5000, toAmount: 6900, price: 13_800 });
  });

  it("exchanges dollars by total rupees and deducts charges from what arrives", () => {
    const sold = read(
      { type: "contra", amount: "50", rupees: "6000", charge: "1000", chargeFrom: "toAccount" },
      { account: wallet, target: bank },
    );
    expect(sold.input).toMatchObject({
      amount: 5000,
      toAmount: 6000,
      price: 12_000,
      charge: 1000,
      chargeFrom: "toAccount",
    });
    const loaded = read(
      { type: "contra", amount: "50", rupees: "6750", charge: "200", chargeFrom: "account" },
      { account: bank, target: wallet },
    );
    expect(loaded.input).toMatchObject({
      amount: 6750,
      toAmount: 5000,
      price: 13_500,
      charge: 200,
      chargeFrom: "account",
    });
  });

  it("saves an expense that is not paid yet for a person, without an account", () => {
    const { input } = read({ isUnpaid: true, personId: "shop" }, { account: bank });
    expect(input).toMatchObject({ type: "expense", accountId: null, personId: "shop", categoryId: "food" });
  });

  it("saves a loan without a category, and one in dollars with its price", () => {
    const { input } = read({ type: "give", personId: "ram", isUnpaid: true }, { account: bank });
    expect(input).toMatchObject({ type: "give", accountId: "bank", personId: "ram", categoryId: null, price: null });
    const dollars = read({ type: "take", personId: "ram", amount: "10", price: "135" }, { account: wallet });
    expect(dollars.input).toMatchObject({ amount: 1000, price: 13_500 });
  });

  it("keeps the rupees of a saved load until its dollars or price change", () => {
    const saved = {
      type: "contra",
      accountId: "bank",
      amount: 13_501,
      toAccountId: "wallet",
      toAmount: 10_000,
      price: 13_500,
    } as MoneyTransaction;
    const sides = { account: bank, target: wallet };
    expect(read({ type: "contra", amount: "100", price: "135" }, sides, saved).input?.amount).toBe(13_501);
    expect(read({ type: "contra", amount: "100", price: "136" }, sides, saved).input?.amount).toBe(13_600);
  });

  it.each<[string, Partial<TransactionForm>, Parameters<typeof readTransaction>[1]]>([
    ["amount", { amount: "" }, { account: bank }],
    ["amount", { amount: "0" }, { account: bank }],
    ["amount", { amount: "12.50" }, { account: bank }],
    ["accountId", {}, {}],
    ["categoryId", { categoryId: "" }, { account: bank }],
    ["toAccountId", { type: "contra" }, { account: bank }],
    ["toAccountId", { type: "contra" }, { account: bank, target: bank }],
    ["price", { type: "contra", amount: "10" }, { account: bank, target: wallet }],
    ["personId", { type: "take" }, { account: bank }],
    ["personId", { isUnpaid: true }, {}],
    ["price", { type: "give", personId: "ram", amount: "10" }, { account: wallet }],
    ["charge", { type: "contra", charge: "x" }, { account: bank, target: cash }],
    ["charge", { type: "contra", charge: "1200", chargeFrom: "toAccount" }, { account: bank, target: cash }],
  ])("explains what is wrong with %s", (field, changes, sides) => {
    const { input, errors } = read(changes, sides);
    expect(input).toBeUndefined();
    expect(Object.keys(errors ?? {})).toEqual([field]);
  });
});

describe("changes from the server", () => {
  const category = (id: string, createdAt: number, name = id) => ({ id, createdAt, name }) as MoneyCategory;

  it("adds, replaces and removes, and applying them twice changes nothing more", () => {
    const first = mergeMoney(EMPTY_MONEY, { categories: [category("a", 1), category("c", 3)], accounts: [bank] });
    const changes = { categories: [category("b", 2), category("c", 3, "new")], deleted: ["a", "unknown"] };
    const second = mergeMoney(first, changes);
    expect(second.categories.map(({ id, name }) => [id, name])).toEqual([
      ["b", "b"],
      ["c", "new"],
    ]);
    expect(second.accounts).toBe(first.accounts);
    expect(mergeMoney(second, changes)).toEqual(second);
  });
});

describe("the chart axis", () => {
  it("ends on a round number", () => {
    expect([0, 7, 80_000, 81_000, 120_000].map(niceMax)).toEqual([0, 8, 80_000, 100_000, 200_000]);
    expect([0, 40_000, 120_000].map(formatCompact)).toEqual(["0", "40K", "1.2L"]);
  });
});
