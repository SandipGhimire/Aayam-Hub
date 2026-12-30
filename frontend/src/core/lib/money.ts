import type { Currency, MoneyAccount, MoneyData, MoneyTransaction, Split } from "@/core/types/money/money.type";
import { addDays, isInRange, type DateRange, type OpenDateRange } from "@/core/utils/date.util";

/*
 * Every sum of the Money module. Balances are never saved: they are worked out from the opening balances and all
 * transactions, so they can't go wrong when an old transaction changes.
 */

/** What an account holds. */
export interface Holding {
  /** In the currency of the account. */
  balance: number;
  /** In rupees. For dollars, what they cost, charges included. */
  value: number;
}

/** What one transaction did to one account or person. */
export interface LedgerLine {
  /** Of the account or person. */
  id: string;
  /** In the currency of the account. Rupees for a person. */
  change: number;
  balance: number;
}

/** What a transaction means for the reports, in rupees. Dollars count for what they cost. */
export interface Result {
  income: number;
  expense: number;
  /** Charges between two rupee accounts. With dollars, a charge is part of what they cost. */
  bankCharges: number;
  /** Gained on dollars that were worth something else than they cost. Below zero for a loss. */
  exchange: number;
  correction: number;
}

/** What happened with the money of one currency, in that currency. */
export interface Flow {
  in: number;
  out: number;
  given: number;
  taken: number;
  /** Rupees that became dollars, or back. Below zero in the currency that went down. Charges are included. */
  loaded: number;
  /** For moving money between two accounts of this currency. */
  charge: number;
  correction: number;
}

export type Flows = Record<Currency, Flow>;

export interface LedgerEntry {
  transaction: MoneyTransaction;
  lines: LedgerLine[];
  result: Result;
  flows: Flows;
  /** What it did to the rupees in accounts and with people. */
  rupeeChange: number;
  /** It spent more dollars than the account had, so their cost is a guess from the last price. */
  isShort: boolean;
}

export interface Ledger {
  accounts: Map<string, Holding>;
  /** Above zero: they owe you. Below zero: you owe them. */
  people: Map<string, number>;
  /** Oldest first. */
  entries: LedgerEntry[];
  /** The accounts that hold dollars. */
  dollarIds: ReadonlySet<string>;
}

/** A price has two decimals and so does a dollar amount in cents. */
const PRICE_AND_CENTS = 100 * 100;

/** What cents are worth in whole rupees. */
export const inRupees = (cents: number, price: number) => Math.round((cents * price) / PRICE_AND_CENTS);

/** What a result adds to everything the user owns, with dollars at what they cost. */
const leftOf = ({ income, expense, bankCharges, exchange, correction }: Result) =>
  income - expense - bankCharges + exchange + correction;

const noResult = (): Result => ({ income: 0, expense: 0, bankCharges: 0, exchange: 0, correction: 0 });

const noFlow = (): Flow => ({ in: 0, out: 0, given: 0, taken: 0, loaded: 0, charge: 0, correction: 0 });
const noFlows = (): Flows => ({ NPR: noFlow(), USD: noFlow() });

function flowsOf(
  { type, amount, toAmount, charge, chargeFrom }: MoneyTransaction,
  from: Currency = "NPR",
  to: Currency = "NPR",
): Flows {
  const flows = noFlows();
  const flow = flows[from];
  if (type === "income") flow.in = amount;
  else if (type === "expense") flow.out = amount;
  else if (type === "give") flow.given = amount;
  else if (type === "take") flow.taken = amount;
  else if (type === "correction") flow.correction = amount;
  else if (from === to) flow.charge = charge;
  else {
    flow.loaded = -(amount + (chargeFrom === "account" ? charge : 0));
    flows[to].loaded = (toAmount ?? 0) - (chargeFrom === "toAccount" ? charge : 0);
  }
  return flows;
}

/** The part of `value` that belongs to `part` of `whole`. All of it when nothing is left. */
const shareOf = (value: number, part: number, whole: number) =>
  part === whole ? value : Math.round((value * part) / whole);

/** Oldest first. Transactions of the same day stay in the order they were added. */
export const compareTransactions = (a: MoneyTransaction, b: MoneyTransaction) =>
  compareText(a.date, b.date) || a.createdAt - b.createdAt || compareText(a.id, b.id);

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Returns the first account (among `accountIds`, or all accounts if omitted) whose balance drops below zero
 * at its opening or after any transaction, or `null` when every checked account stays at zero or above.
 */
export function findNegativeAccount(
  data: Pick<MoneyData, "accounts" | "transactions">,
  accountIds?: Iterable<string | null | undefined>,
): MoneyAccount | null {
  const filter = accountIds ? new Set([...accountIds].filter((id): id is string => !!id)) : null;
  const targets = filter ? data.accounts.filter(({ id }) => filter.has(id)) : data.accounts;
  const sorted = [...data.transactions].sort(compareTransactions);

  for (const account of targets) {
    let balance = account.openingBalance;
    if (balance < 0) return account;
    for (const tx of sorted) {
      if (tx.accountId === account.id) {
        if (tx.type === "income" || tx.type === "take" || tx.type === "correction") balance += tx.amount;
        else if (tx.type === "expense" || tx.type === "give") balance -= tx.amount;
        else if (tx.type === "contra") balance -= tx.amount + (tx.chargeFrom === "account" ? tx.charge : 0);
      }
      if (tx.toAccountId === account.id && tx.type === "contra") {
        balance += (tx.toAmount ?? 0) - (tx.chargeFrom === "toAccount" ? tx.charge : 0);
      }
      if (balance < 0) return account;
    }
  }
  return null;
}

/** Goes through all transactions once, and works out every balance and result on the way. */
export function buildLedger(data: Pick<MoneyData, "accounts" | "people" | "transactions">): Ledger {
  const accounts = new Map<string, Holding>();
  const people = new Map(data.people.map(({ id, openingBalance }) => [id, openingBalance]));
  const byId = new Map(data.accounts.map((account) => [account.id, account]));
  const dollarIds = new Set(data.accounts.filter(({ currency }) => currency === "USD").map(({ id }) => id));
  /** The last price that was typed, for dollars the app knows no cost of. */
  let lastPrice = 0;

  for (const account of [...data.accounts].sort((a, b) => compareText(a.openingDate, b.openingDate))) {
    const { id, currency, openingBalance: balance, openingPrice } = account;
    if (openingPrice !== null) lastPrice = openingPrice;
    accounts.set(id, { balance, value: currency === "NPR" ? balance : inRupees(balance, openingPrice ?? 0) });
  }

  function record(transaction: MoneyTransaction): LedgerEntry {
    const { type, amount, charge, chargeFrom, price } = transaction;
    const lines: LedgerLine[] = [];
    const result = noResult();
    let isShort = false;
    if (price !== null) lastPrice = price;

    function move(account: MoneyAccount, change: number, value: number): void {
      const { balance, value: before } = accounts.get(account.id) ?? { balance: 0, value: 0 };
      const next = { balance: balance + change, value: before + value };
      accounts.set(account.id, next);
      lines.push({ id: account.id, change, balance: next.balance });
    }

    function movePerson(id: string, change: number): void {
      const balance = (people.get(id) ?? 0) + change;
      people.set(id, balance);
      lines.push({ id, change, balance });
    }

    /** Puts money into an account. `cost` is what it cost in rupees. */
    function putIn(account: MoneyAccount, added: number, cost: number): void {
      const { balance, value } = accounts.get(account.id) ?? { balance: 0, value: 0 };
      if (account.currency === "NPR" || balance >= 0) return move(account, added, cost);
      // Dollars that were spent before the app knew of them. Their cost was a guess, and now it is known.
      const covered = Math.min(added, -balance);
      const guessed = shareOf(-value, covered, -balance);
      const real = shareOf(cost, covered, added);
      result.exchange += guessed - real;
      move(account, added, cost + guessed - real);
    }

    /** Takes money out of an account, and gives back what it cost in rupees. */
    function takeOut(account: MoneyAccount, taken: number): number {
      if (account.currency === "NPR") {
        move(account, -taken, -taken);
        return taken;
      }
      const { balance, value } = accounts.get(account.id) ?? { balance: 0, value: 0 };
      const known = Math.min(taken, Math.max(balance, 0));
      const unknown = taken - known;
      const cost = (known > 0 ? shareOf(value, known, balance) : 0) + inRupees(unknown, lastPrice);
      if (unknown > 0) isShort = true;
      move(account, -taken, -cost);
      return cost;
    }

    const account = byId.get(transaction.accountId ?? "");
    const target = byId.get(transaction.toAccountId ?? "");
    const { personId } = transaction;
    /** What the amount is worth, at the price that was typed. */
    const worth = account?.currency === "USD" ? inRupees(amount, price ?? 0) : amount;

    if (type === "income") {
      if (account) putIn(account, amount, worth);
      else if (personId) movePerson(personId, amount);
      result.income = worth;
    } else if (type === "expense") {
      if (account) result.expense = takeOut(account, amount);
      else if (personId) {
        movePerson(personId, -amount);
        result.expense = amount;
      }
    } else if (type === "give" && account && personId) {
      result.exchange += worth - takeOut(account, amount);
      movePerson(personId, worth);
    } else if (type === "take" && account && personId) {
      putIn(account, amount, worth);
      movePerson(personId, -worth);
    } else if (type === "contra" && account && target) {
      const cost = takeOut(account, amount + (chargeFrom === "account" ? charge : 0));
      const arrived = (transaction.toAmount ?? 0) - (chargeFrom === "toAccount" ? charge : 0);
      if (target.currency === "USD") {
        putIn(target, arrived, cost);
      } else {
        putIn(target, arrived, arrived);
        if (account.currency === "NPR") result.bankCharges = cost - arrived;
        else result.exchange += arrived - cost;
      }
    } else if (type === "correction") {
      if (personId) {
        movePerson(personId, amount);
        result.correction = amount;
      } else if (account && amount < 0) {
        result.correction = -takeOut(account, -amount);
      } else if (account) {
        const { balance, value } = accounts.get(account.id) ?? { balance: 0, value: 0 };
        const isKnown = account.currency === "USD" && balance > 0;
        const added = isKnown ? Math.round((value * amount) / balance) : inRupees(amount, lastPrice);
        result.correction = account.currency === "NPR" ? amount : added;
        putIn(account, amount, result.correction);
      }
    }

    const rupeeChange = lines.reduce((sum, { id, change }) => (dollarIds.has(id) ? sum : sum + change), 0);
    const flows = flowsOf(transaction, account?.currency, target?.currency);
    return { transaction, lines, result, flows, rupeeChange, isShort };
  }

  const entries = [...data.transactions].sort(compareTransactions).map(record);
  return { accounts, people, entries, dollarIds };
}

export interface Totals {
  /** In accounts, each currency by itself. */
  have: Split;
  /** People owe rupees. */
  toCollect: number;
  toGive: number;
  /** The rupees in accounts, with what is still to collect and to give. */
  net: number;
}

export function totalsOf({ accounts, people, dollarIds }: Pick<Ledger, "accounts" | "people" | "dollarIds">): Totals {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const balances = [...people.values()];
  const have: Split = { NPR: 0, USD: 0 };
  for (const [id, { balance }] of accounts) have[dollarIds.has(id) ? "USD" : "NPR"] += balance;
  const toCollect = sum(balances.filter((balance) => balance > 0));
  const toGive = -sum(balances.filter((balance) => balance < 0)) || 0;
  return { have, toCollect, toGive, net: have.NPR + toCollect - toGive };
}

export interface CategoryTotal {
  /** In rupees, with dollars at what they cost. To compare categories. */
  value: number;
  amounts: Split;
}

export interface Summary extends Result {
  /** What all of it added to everything the user owns, with dollars at what they cost. */
  left: number;
  flows: Flows;
  /** Income or expense per category id. */
  categories: Map<string, CategoryTotal>;
}

/** Adds up the results of a month, a fiscal year or any other range. */
export function summarize({ entries }: Pick<Ledger, "entries">, range: OpenDateRange): Summary {
  const total = noResult();
  const flows = noFlows();
  const categories = new Map<string, CategoryTotal>();
  for (const { transaction, result, flows: moved } of entries) {
    if (!isInRange(transaction.date, range)) continue;
    addTo(total, result);
    addTo(flows.NPR, moved.NPR);
    addTo(flows.USD, moved.USD);
    const { categoryId } = transaction;
    if (!categoryId) continue;
    const category = categories.get(categoryId) ?? { value: 0, amounts: { NPR: 0, USD: 0 } };
    category.value += result.income + result.expense;
    addTo(category.amounts, { NPR: moved.NPR.in + moved.NPR.out, USD: moved.USD.in + moved.USD.out });
    categories.set(categoryId, category);
  }
  return { ...total, left: leftOf(total), flows, categories };
}

function addTo<K extends string>(total: Record<K, number>, added: Record<K, number>): void {
  for (const key of Object.keys(total) as K[]) total[key] += added[key];
}

/** One figure of both currencies. */
export const splitOf = ({ NPR, USD }: Flows, read: (flow: Flow) => number): Split => ({
  NPR: read(NPR),
  USD: read(USD),
});

export interface StatementRow extends LedgerLine {
  transaction: MoneyTransaction;
}

export interface Statement {
  /** The balance before the first row. */
  opening: number;
  /** Oldest first. */
  rows: StatementRow[];
  /** Everything that came in, or that a person owes you more. */
  debit: number;
  /** Everything that went out, or that a person owes you less. */
  credit: number;
  closing: number;
}

/** The statement of one account or person. */
export function statementOf(
  { entries }: Pick<Ledger, "entries">,
  { id, openingBalance }: { id: string; openingBalance: number },
  range: OpenDateRange = { from: null, to: null },
): Statement {
  const rows: StatementRow[] = [];
  let opening = openingBalance;
  let debit = 0;
  let credit = 0;
  for (const { transaction, lines } of entries) {
    const line = lines.find((item) => item.id === id);
    if (!line) continue;
    if (range.from !== null && transaction.date < range.from) opening = line.balance;
    if (!isInRange(transaction.date, range)) continue;
    rows.push({ ...line, transaction });
    if (line.change > 0) debit += line.change;
    else credit -= line.change;
  }
  return { opening, rows, debit, credit, closing: opening + debit - credit };
}

export interface NetPoint {
  date: string;
  net: number;
}

/** The net rupees at the end of every day of a range. */
export function netOverTime(ledger: Ledger, { from, to }: DateRange): NetPoint[] {
  // Backwards from today's total, so that opening balances need no special care.
  let net = totalsOf(ledger).net;
  let index = ledger.entries.length - 1;
  const points: NetPoint[] = [];
  const undoUntil = (date: string) => {
    for (; index >= 0 && ledger.entries[index]!.transaction.date > date; index--) {
      net -= ledger.entries[index]!.rupeeChange;
    }
  };
  for (let date = to; date >= from; date = addDays(date, -1)) {
    undoUntil(date);
    points.push({ date, net });
  }
  return points.reverse();
}
