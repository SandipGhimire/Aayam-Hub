import type {
  MoneyAccount,
  MoneyCategory,
  MoneyPerson,
  MoneyTransaction,
  TransactionType,
} from "@/core/types/money/money.type";
import { isInRange, type DateRange } from "@/core/utils/date.util";
import { amountToText, formatPrice } from "@/core/utils/amount.util";

export interface Names {
  accounts: ReadonlyMap<string, MoneyAccount>;
  people: ReadonlyMap<string, MoneyPerson>;
  categories: ReadonlyMap<string, MoneyCategory>;
}

/** An empty text or `null` matches everything. */
export interface HistoryFilter {
  search: string;
  type: TransactionType | "";
  accountId: string;
  personId: string;
  categoryId: string;
  period: DateRange | null;
}

export const NO_FILTER: HistoryFilter = {
  search: "",
  type: "",
  accountId: "",
  personId: "",
  categoryId: "",
  period: null,
};

function namesIn(transaction: MoneyTransaction, { accounts, people, categories }: Names) {
  const { accountId, toAccountId, personId, categoryId } = transaction;
  return {
    account: accounts.get(accountId ?? "")?.name ?? "",
    toAccount: accounts.get(toAccountId ?? "")?.name ?? "",
    person: people.get(personId ?? "")?.name ?? "",
    category: categories.get(categoryId ?? "")?.name ?? "",
  };
}

/** Searches in notes and names. Keeps the order. */
export function filterTransactions(transactions: MoneyTransaction[], filter: HistoryFilter, names: Names) {
  const words = filter.search.toLowerCase().split(/\s+/).filter(Boolean);
  return transactions.filter((item) => {
    if (filter.type && item.type !== filter.type) return false;
    if (filter.accountId && item.accountId !== filter.accountId && item.toAccountId !== filter.accountId) return false;
    if (filter.personId && item.personId !== filter.personId) return false;
    if (filter.categoryId && item.categoryId !== filter.categoryId) return false;
    if (filter.period && !isInRange(item.date, filter.period)) return false;
    if (words.length === 0) return true;
    const text = [item.note, ...Object.values(namesIn(item, names))].join("\n").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Splits a sorted list where the date changes. */
export function groupByDate(transactions: MoneyTransaction[]): { date: string; items: MoneyTransaction[] }[] {
  const groups: { date: string; items: MoneyTransaction[] }[] = [];
  for (const item of transactions) {
    const last = groups.at(-1);
    if (last?.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }
  return groups;
}

/** Text that a spreadsheet would run as a formula gets a quote in front. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const CSV_HEADER = [
  "Nepali date",
  "English date",
  "Type",
  "Account",
  "Amount",
  "Currency",
  "To account",
  "Amount to",
  "Currency to",
  "Rate per dollar",
  "Charge",
  "Charge taken from",
  "Person",
  "Category",
  "Note",
];

/** For Excel and other spreadsheets. */
export function toCsv(transactions: MoneyTransaction[], names: Names, toNepaliText: (date: string) => string): string {
  const rows = transactions.map((item) => {
    const { account, toAccount, person, category } = namesIn(item, names);
    const currency = names.accounts.get(item.accountId ?? "")?.currency ?? "NPR";
    const toCurrency = names.accounts.get(item.toAccountId ?? "")?.currency ?? "NPR";
    const chargeCurrency = item.chargeFrom === "toAccount" ? toCurrency : currency;
    const texts = [
      toNepaliText(item.date),
      item.date,
      item.type,
      csvCell(account),
      amountToText(item.amount, currency),
      currency,
      csvCell(toAccount),
      item.toAmount === null ? "" : amountToText(item.toAmount, toCurrency),
      item.toAmount === null ? "" : toCurrency,
      item.price === null ? "" : formatPrice(item.price),
      item.charge > 0 ? amountToText(item.charge, chargeCurrency) : "",
      item.charge > 0 ? csvCell(item.chargeFrom === "toAccount" ? toAccount : account) : "",
      csvCell(person),
      csvCell(category),
      csvCell(item.note),
    ];
    return texts.join(",");
  });
  // The mark at the start tells Excel that the text is UTF-8.
  return `\uFEFF${[CSV_HEADER.join(","), ...rows].join("\r\n")}\r\n`;
}
