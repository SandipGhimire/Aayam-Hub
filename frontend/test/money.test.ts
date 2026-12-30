import { describe, expect, it } from "vitest";

import { buildLedger, findNegativeAccount, statementOf, summarize, totalsOf } from "@/core/lib/money";
import type { Currency, MoneyAccount, MoneyPerson, MoneyTransaction } from "@/core/types/money/money.type";
import { formatAmount, formatPrice, parseAmount, parsePrice } from "@/core/utils/amount.util";

const date = "2026-12-25";
const always = { from: null, to: null };

const account = (id: string, openingBalance = 0, currency: Currency = "NPR", openingPrice: number | null = null) =>
  ({
    id,
    name: id,
    color: "#7ec1f0",
    type: "bank",
    currency,
    openingBalance,
    openingDate: date,
    openingPrice,
    archived: false,
    createdAt: 0,
  }) satisfies MoneyAccount;

const person = (id: string, openingBalance = 0): MoneyPerson => ({
  id,
  name: id,
  phone: "",
  note: "",
  openingBalance,
  openingDate: date,
  dueDate: null,
  archived: false,
  createdAt: 0,
});

/** Transactions in the order they were added. */
const list = (...items: Partial<MoneyTransaction>[]) =>
  items.map(
    (item, index): MoneyTransaction => ({
      id: `t${index}`,
      type: "expense",
      date,
      accountId: null,
      amount: 0,
      toAccountId: null,
      toAmount: null,
      charge: 0,
      chargeFrom: null,
      price: null,
      personId: null,
      categoryId: null,
    subscriptionId: null,
      note: "",
      createdAt: index,
      ...item,
    }),
  );

const accounts = [account("cash", 10_000), account("bank", 100_000), account("wallet", 0, "USD")];
const people = [person("shop"), person("client"), person("friend")];
const ledgerOf = (...items: Partial<MoneyTransaction>[]) =>
  buildLedger({ accounts, people, transactions: list(...items) });

const load = (toAmount: number, price: number, charge = 0, more: Partial<MoneyTransaction> = {}) => ({
  type: "contra" as const,
  accountId: "bank",
  amount: Math.round((toAmount * price) / 10_000),
  toAccountId: "wallet",
  toAmount,
  price,
  charge,
  chargeFrom: charge ? ("account" as const) : null,
  ...more,
});

describe("people, as in section 2.3 of the plan", () => {
  it("counts something bought on credit once, also after it is paid", () => {
    const bought = { type: "expense", personId: "shop", amount: 500 } as const;
    expect(ledgerOf(bought).people.get("shop")).toBe(-500);
    const ledger = ledgerOf(bought, { type: "give", personId: "shop", accountId: "cash", amount: 500 });
    expect(ledger.people.get("shop")).toBe(0);
    expect(ledger.accounts.get("cash")?.balance).toBe(9500);
    expect(summarize(ledger, always).expense).toBe(500);
  });

  it("counts a finished job once, and keeps what is still to collect", () => {
    const ledger = ledgerOf(
      { type: "income", personId: "client", amount: 20_000 },
      { type: "take", personId: "client", accountId: "bank", amount: 10_000 },
    );
    expect(ledger.people.get("client")).toBe(10_000);
    expect(summarize(ledger, always).income).toBe(20_000);
  });

  it("counts lent money as an expense only when it never comes back", () => {
    const lent = { type: "give", personId: "friend", accountId: "cash", amount: 5000 } as const;
    expect(ledgerOf(lent).people.get("friend")).toBe(5000);
    expect(summarize(ledgerOf(lent), always).expense).toBe(0);
    const lost = ledgerOf(lent, { type: "expense", personId: "friend", amount: 5000 });
    expect(lost.people.get("friend")).toBe(0);
    expect(summarize(lost, always).expense).toBe(5000);
  });
});

describe("contra between rupee accounts", () => {
  it("moves money without income or expense", () => {
    const ledger = ledgerOf({ type: "contra", accountId: "bank", amount: 5000, toAccountId: "cash", toAmount: 5000 });
    expect([ledger.accounts.get("bank")?.balance, ledger.accounts.get("cash")?.balance]).toEqual([95_000, 15_000]);
    expect(summarize(ledger, always)).toMatchObject({ income: 0, expense: 0, bankCharges: 0, left: 0 });
  });

  it.each([
    ["account", 94_990, 15_000],
    ["toAccount", 95_000, 14_990],
  ] as const)("takes a charge from the %s", (chargeFrom, bank, cash) => {
    const ledger = ledgerOf({
      type: "contra",
      accountId: "bank",
      amount: 5000,
      toAccountId: "cash",
      toAmount: 5000,
      charge: 10,
      chargeFrom,
    });
    expect([ledger.accounts.get("bank")?.balance, ledger.accounts.get("cash")?.balance]).toEqual([bank, cash]);
    expect(summarize(ledger, always)).toMatchObject({ bankCharges: 10, left: -10 });
  });
});

describe("dollars, as in section 3 of the plan", () => {
  const loads = [load(10_000, 13_500, 200), load(5000, 13_800, 100)];
  const subscription = { type: "expense", accountId: "wallet", amount: 1599, categoryId: "subscriptions" } as const;

  it("averages the cost of every load, charges included", () => {
    expect(ledgerOf(loads[0]!).accounts.get("wallet")).toEqual({ balance: 10_000, value: 13_700 });
    expect(ledgerOf(...loads).accounts.get("wallet")).toEqual({ balance: 15_000, value: 20_700 });
    const ledger = ledgerOf(...loads, subscription);
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 13_401, value: 18_493 });
    expect(ledger.accounts.get("bank")?.balance).toBe(100_000 - 13_700 - 7000);
    const summary = summarize(ledger, always);
    expect([summary.expense, summary.bankCharges, summary.categories.get("subscriptions")]).toEqual([
      2207,
      0,
      { value: 2207, amounts: { NPR: 0, USD: 1599 } },
    ]);
  });

  it("supports opening dollars with no NPR rate until converted", () => {
    const transitted = [account("bank", 0), account("wallet", 5000, "USD", null)];
    const initial = buildLedger({ accounts: transitted, people: [], transactions: [] });
    expect(initial.accounts.get("wallet")).toEqual({ balance: 5000, value: 0 });

    const converted = buildLedger({
      accounts: transitted,
      people: [],
      transactions: list({
        type: "contra",
        accountId: "wallet",
        amount: 5000,
        toAccountId: "bank",
        toAmount: 6000,
        price: 12_000,
        charge: 1000,
        chargeFrom: "toAccount",
      }),
    });
    expect(converted.accounts.get("wallet")).toEqual({ balance: 0, value: 0 });
    expect(converted.accounts.get("bank")).toEqual({ balance: 5000, value: 5000 });
    expect(summarize(converted, always)).toMatchObject({ exchange: 5000, left: 5000 });
  });

  it("takes a load out of the rupees and adds it to the dollars", () => {
    const before = totalsOf(ledgerOf()).have;
    const byBank = ledgerOf(load(10_000, 13_500, 200));
    expect(totalsOf(byBank).have).toEqual({ NPR: before.NPR - 13_700, USD: 10_000 });
    expect(summarize(byBank, always).flows).toMatchObject({ NPR: { loaded: -13_700 }, USD: { loaded: 10_000 } });
    const byWallet = ledgerOf(load(10_000, 13_500, 150, { chargeFrom: "toAccount" }));
    expect(totalsOf(byWallet).have).toEqual({ NPR: before.NPR - 13_500, USD: 9850 });
    const sold = { type: "contra", accountId: "wallet", amount: 4000, toAccountId: "bank", toAmount: 5600, price: 14_000 } as const;
    const back = ledgerOf(load(10_000, 13_500, 200), sold);
    expect(totalsOf(back).have).toEqual({ NPR: before.NPR - 13_700 + 5600, USD: 6000 });
    expect(summarize(back, always)).toMatchObject({ income: 0, expense: 0, exchange: 120 });
  });

  it("gets fewer dollars when the wallet pays the charge", () => {
    const ledger = ledgerOf(load(10_000, 13_500, 150, { chargeFrom: "toAccount" }));
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 9850, value: 13_500 });
  });

  it("leaves nothing over when every dollar is spent, in any number of steps", () => {
    const spend = (amount: number) => ({ type: "expense", accountId: "wallet", amount }) as const;
    const ledger = ledgerOf(...loads, spend(1), spend(3333), spend(3333), spend(8333));
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 0, value: 0 });
    expect(summarize(ledger, always).expense).toBe(20_700);
  });

  it("works out later costs again when an old load changes", () => {
    const ledger = ledgerOf(load(10_000, 14_000, 200), loads[1]!, subscription);
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 13_401, value: 21_200 - 2260 });
  });

  it("values income in dollars at the price of the day", () => {
    const ledger = ledgerOf({ type: "income", accountId: "wallet", amount: 5000, price: 13_600 });
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 5000, value: 6800 });
    expect(summarize(ledger, always).income).toBe(6800);
  });

  it("starts with the dollars and price of the opening balance", () => {
    const { accounts } = buildLedger({ accounts: [account("d", 5000, "USD", 13_500)], people, transactions: [] });
    expect(accounts.get("d")).toEqual({ balance: 5000, value: 6750 });
  });

  it("moves the cost along to another dollar account", () => {
    const transactions = list(load(10_000, 13_500, 200), {
      type: "contra",
      accountId: "wallet",
      amount: 4000,
      toAccountId: "card",
      toAmount: 4000,
    });
    const ledger = buildLedger({ accounts: [...accounts, account("card", 0, "USD")], people, transactions });
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 6000, value: 8220 });
    expect(ledger.accounts.get("card")).toEqual({ balance: 4000, value: 5480 });
    expect(summarize(ledger, always).left).toBe(0);
  });

  it("shows the difference as an exchange gain when dollars become rupees", () => {
    const ledger = ledgerOf(load(10_000, 13_500), {
      type: "contra",
      accountId: "wallet",
      amount: 5000,
      toAccountId: "bank",
      toAmount: 6900,
      price: 13_800,
    });
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 5000, value: 6750 });
    expect(summarize(ledger, always)).toMatchObject({ income: 0, exchange: 150, left: 150 });
  });

  it("uses the last price for dollars it does not know of, and settles it with the next load", () => {
    const tooMuch = [load(1000, 13_500), { type: "expense", accountId: "wallet", amount: 2000 } as const];
    const short = ledgerOf(...tooMuch);
    expect(short.entries.map(({ isShort }) => isShort)).toEqual([false, true]);
    expect(short.accounts.get("wallet")).toEqual({ balance: -1000, value: -1350 });
    expect(summarize(short, always).expense).toBe(2700);

    const settled = ledgerOf(...tooMuch, load(3000, 14_000));
    expect(settled.accounts.get("wallet")).toEqual({ balance: 2000, value: 2800 });
    expect(summarize(settled, always).exchange).toBe(-50);
  });
});

describe("corrections", () => {
  it("go up or down, for accounts and people", () => {
    const ledger = ledgerOf(
      { type: "correction", accountId: "cash", amount: -150 },
      { type: "correction", personId: "friend", amount: 100 },
      load(10_000, 13_500),
      { type: "correction", accountId: "wallet", amount: 1000 },
      { type: "correction", accountId: "wallet", amount: -2000 },
    );
    expect(ledger.accounts.get("cash")?.balance).toBe(9850);
    expect(ledger.people.get("friend")).toBe(100);
    expect(ledger.accounts.get("wallet")).toEqual({ balance: 9000, value: 12_150 });
    expect(summarize(ledger, always).correction).toBe(-150 + 100 + 1350 - 2700);
  });
});

describe("statements and reports", () => {
  const items = [
    { type: "income", accountId: "bank", amount: 80_000, date: "2026-12-10", categoryId: "salary" },
    { type: "expense", accountId: "bank", amount: 1200, date: "2026-12-20", categoryId: "food" },
    { type: "expense", accountId: "bank", amount: 300, date: "2026-12-15", categoryId: "food" },
  ] as const;

  it("lists by date, whatever the order they were added in", () => {
    const statement = statementOf(ledgerOf(...items), accounts[1]!);
    expect(statement.rows.map(({ change, balance }) => [change, balance])).toEqual([
      [80_000, 180_000],
      [-300, 179_700],
      [-1200, 178_500],
    ]);
    expect(statement).toMatchObject({ opening: 100_000, debit: 80_000, credit: 1500, closing: 178_500 });
  });

  it("opens a period with the balance before it", () => {
    const ledger = ledgerOf(...items);
    const period = { from: "2026-12-15", to: "2026-12-19" };
    expect(statementOf(ledger, accounts[1]!, period)).toMatchObject({ opening: 180_000, credit: 300, closing: 179_700 });
    const later = { from: "2027-01-01", to: "2027-01-31" };
    expect(statementOf(ledger, accounts[1]!, later)).toMatchObject({ opening: 178_500, rows: [], closing: 178_500 });
    expect(summarize(ledger, period)).toMatchObject({ income: 0, expense: 300, left: -300 });
    expect([...summarize(ledger, always).categories]).toEqual([
      ["salary", { value: 80_000, amounts: { NPR: 80_000, USD: 0 } }],
      ["food", { value: 1500, amounts: { NPR: 1500, USD: 0 } }],
    ]);
  });

  it("adds up what you have, as in section 5.1 of the plan", () => {
    const holdings: [string, { balance: number; value: number }][] = [
      ["cash", { balance: 4200, value: 4200 }],
      ["bank", { balance: 106_925, value: 106_925 }],
      ["wallet", { balance: 13_401, value: 18_493 }],
    ];
    const balances = [["ram", 5000] as const, ["shop", -1500] as const];
    const totals = totalsOf({ accounts: new Map(holdings), people: new Map(balances), dollarIds: new Set(["wallet"]) });
    expect(totals).toEqual({ have: { NPR: 111_125, USD: 13_401 }, toCollect: 5000, toGive: 1500, net: 114_625 });
  });
});

describe("random transactions", () => {
  /** Always the same numbers for a seed, so that a failure can be repeated. */
  function randomFrom(seed: number) {
    let state = seed;
    return (max: number) => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      return Math.floor((state / 2 ** 32) * max);
    };
  }

  it("never create or lose a rupee", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const random = randomFrom(seed);
      const pick = <T>(items: readonly T[]) => items[random(items.length)] as T;
      const mine = [
        account("a", 50_000),
        account("b", -2000),
        account("x", 20_000, "USD", 13_333),
        account("y", 0, "USD"),
      ];
      const known = [person("p", 700), person("q", -300)];

      const items = Array.from({ length: 60 }, (): Partial<MoneyTransaction> => {
        const type = pick(["income", "expense", "contra", "give", "take", "correction"] as const);
        const from = pick(mine);
        const target = pick(mine.filter((other) => other !== from));
        const amount = 1 + random(9000);
        const price = 13_000 + random(1500);
        const base = { type, amount, date: `2026-12-${String(1 + random(28)).padStart(2, "0")}` };
        const isPersonal = random(3) === 0;
        if (type === "contra") {
          const chargeFrom = pick([null, "account", "toAccount"] as const);
          const isExchange = from.currency !== target.currency;
          const toAmount = !isExchange
            ? amount
            : Math.max(1, Math.round(from.currency === "NPR" ? (amount * 10_000) / price : (amount * price) / 10_000));
          const charge = chargeFrom ? random(Math.min(toAmount, 50)) : 0;
          const accounts = { accountId: from.id, toAccountId: target.id, toAmount };
          return { ...base, ...accounts, charge, chargeFrom, price: isExchange ? price : null };
        }
        if (type === "give" || type === "take") {
          return {
            ...base,
            accountId: from.id,
            personId: pick(known).id,
            price: from.currency === "USD" ? price : null,
          };
        }
        const signed = type === "correction" && random(2) ? -amount : amount;
        if (isPersonal) return { ...base, amount: signed, personId: pick(known).id };
        const needsPrice = type === "income" && from.currency === "USD";
        return { ...base, amount: signed, accountId: from.id, price: needsPrice ? price : null };
      });

      const data = { accounts: mine, people: known, transactions: list(...items) };
      const before = totalsOf(buildLedger({ ...data, transactions: [] }));
      const ledger = buildLedger(data);
      const after = totalsOf(ledger);
      const summary = summarize(ledger, always);
      const worth = ({ accounts, people }: typeof ledger) =>
        [...accounts.values()].reduce((sum, { value }) => sum + value, 0) + [...people.values()].reduce((a, b) => a + b, 0);
      expect(worth(ledger) - worth(buildLedger({ ...data, transactions: [] })), `seed ${seed}`).toBe(summary.left);

      // Each currency adds up by itself too.
      const { NPR, USD } = summary.flows;
      expect(after.have.USD - before.have.USD, `seed ${seed}`).toBe(
        USD.in - USD.out - USD.given + USD.taken + USD.loaded - USD.charge + USD.correction,
      );
      const rupees = ledger.entries.reduce((sum, { rupeeChange }) => sum + rupeeChange, 0);
      expect(after.net - before.net, `seed ${seed}`).toBe(rupees);
      const inAccounts = ledger.entries.flatMap(({ lines }) => lines).filter(({ id }) => id === "a" || id === "b");
      expect(after.have.NPR - before.have.NPR, `seed ${seed}`).toBe(inAccounts.reduce((sum, { change }) => sum + change, 0));
      const isWithPeopleOnly = ({ transaction }: (typeof ledger.entries)[number]) => transaction.accountId === null;
      const besides = summarize({ entries: ledger.entries.filter(isWithPeopleOnly) }, always).flows.NPR;
      expect(after.have.NPR - before.have.NPR, `seed ${seed}`).toBe(
        NPR.in - NPR.out - NPR.given + NPR.taken + NPR.loaded - NPR.charge + NPR.correction -
          (besides.in - besides.out + besides.correction),
      );

      for (const item of mine) {
        const holding = ledger.accounts.get(item.id)!;
        expect(statementOf(ledger, item).closing).toBe(holding.balance);
        if (item.currency === "NPR") expect(holding.value).toBe(holding.balance);
        else if (holding.balance === 0) expect(holding.value).toBe(0);
        else expect(Math.sign(holding.value) * Math.sign(holding.balance), `seed ${seed}`).not.toBe(-1);
      }
      for (const item of known) expect(statementOf(ledger, item).closing).toBe(ledger.people.get(item.id));
      expect(buildLedger({ ...data, transactions: [...data.transactions].reverse() })).toEqual(ledger);
    }
  });
});

describe("amounts as text", () => {
  it("groups rupees in lakhs, and shows cents for dollars", () => {
    expect(formatAmount(129_618, "NPR")).toBe("Rs 1,29,618");
    expect(formatAmount(-150, "NPR")).toBe("(Rs 150)");
    expect(formatAmount(13_401, "USD")).toBe("$ 134.01");
    expect(formatAmount(-123_456_789, "USD")).toBe("($ 1,234,567.89)");
    expect(formatPrice(13_500)).toBe("135.00");
  });

  it("reads what was typed without rounding", () => {
    expect(["1200", "1,29,618", " 50 ", "0"].map((text) => parseAmount(text, "NPR"))).toEqual([1200, 129_618, 50, 0]);
    expect(["15.99", "1.1", "7.", ".5", ".50", "1,000"].map((text) => parseAmount(text, "USD"))).toEqual([
      1599, 110, 700, 50, 50, 100_000,
    ]);
    expect(parsePrice("135.5")).toBe(13_550);
  });

  it.each(["", "abc", "-5", "1.999", ".999", ".", "1e5", "99999999999"])("refuses %j", (text) => {
    expect(parseAmount(text, "USD")).toBeNull();
  });

  it("refuses paisa", () => {
    expect(parseAmount("12.50", "NPR")).toBeNull();
  });
});

describe("findNegativeAccount", () => {
  it("flags an account that goes below zero at any point", () => {
    const mine = [account("cash", 1000), account("wallet", 500, "USD", 13_500)];
    expect(
      findNegativeAccount({ accounts: mine, transactions: list({ type: "expense", accountId: "cash", amount: 1000 }) }),
    ).toBeNull();
    expect(
      findNegativeAccount({ accounts: mine, transactions: list({ type: "expense", accountId: "cash", amount: 1001 }) })?.id,
    ).toBe("cash");
    expect(
      findNegativeAccount({
        accounts: mine,
        transactions: list({ type: "correction", accountId: "wallet", amount: -501 }),
      })?.id,
    ).toBe("wallet");
    // Going negative on an earlier date before an income still fails.
    expect(
      findNegativeAccount({
        accounts: [account("cash", 0)],
        transactions: list(
          { type: "income", date: "2026-12-26", accountId: "cash", amount: 500 },
          { type: "expense", date: "2026-12-25", accountId: "cash", amount: 100 },
        ),
      })?.id,
    ).toBe("cash");
  });
});
