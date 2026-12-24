export type Currency = "NPR" | "USD";
/** Rupees and dollars side by side. They are never added up for the user, because every load has its own rate. */
export type Split = Record<Currency, number>;
export type AccountType = "cash" | "bank" | "wallet";
export type CategoryKind = "income" | "expense";
export type CycleUnit = "day" | "week" | "month" | "year";
export type TransactionType = "income" | "expense" | "contra" | "give" | "take" | "correction";

/*
 * Rupees are whole numbers and dollars are in cents. A price is rupees per dollar with two decimals, so 13500 is
 * 135.00. Dates are English ones, such as "2026-12-25".
 */

export interface MoneyAccount {
  id: string;
  name: string;
  color: string;
  type: AccountType;
  currency: Currency;
  openingBalance: number;
  openingDate: string;
  /** What the first dollars cost. Only for dollar accounts. */
  openingPrice: number | null;
  archived: boolean;
  createdAt: number;
}

export interface MoneyPerson {
  id: string;
  name: string;
  phone: string;
  note: string;
  /** Above zero: they owe you. Below zero: you owe them. */
  openingBalance: number;
  openingDate: string;
  dueDate: string | null;
  archived: boolean;
  createdAt: number;
}

export interface MoneyCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  archived: boolean;
  createdAt: number;
}

export interface MoneySubscription {
  id: string;
  name: string;
  color: string;
  currency: Currency;
  /** What the next renewal is expected to cost. */
  amount: number;
  /** The account that usually pays. */
  accountId: string | null;
  categoryId: string;
  /** Every 3 months is 3 and "month". */
  cycleCount: number;
  cycleUnit: CycleUnit;
  renewDate: string;
  /** How long before a renewal the reminder starts, for this and later renewals. */
  remindDays: number;
  /** The day the reminder starts. Follows from the two above, unless the user chose another day. */
  alertDate: string;
  note: string;
  /** Cancelled by the user. */
  archived: boolean;
  createdAt: number;
}

export interface MoneyTransaction {
  id: string;
  type: TransactionType;
  date: string;
  accountId: string | null;
  /** In the currency of the account. Only a correction can be below zero. */
  amount: number;
  toAccountId: string | null;
  /** In the currency of the other account, before a charge on that side. */
  toAmount: number | null;
  /** In the currency of the account that pays it. */
  charge: number;
  chargeFrom: "account" | "toAccount" | null;
  price: number | null;
  /** Give and take, and an income or expense that is not paid yet. */
  personId: string | null;
  categoryId: string | null;
  /** The subscription that this expense renewed. */
  subscriptionId: string | null;
  note: string;
  createdAt: number;
}

/** The lists of the module, named as in the API. */
export type MoneyKind = keyof MoneyData;

/** What the server has changed since a revision. */
export interface MoneyChanges extends MoneyData {
  revision: number;
  /** Ids from any of the lists. */
  deleted: string[];
}

export interface MoneyData {
  accounts: MoneyAccount[];
  people: MoneyPerson[];
  categories: MoneyCategory[];
  subscriptions: MoneySubscription[];
  transactions: MoneyTransaction[];
}

export type MoneyRow = MoneyData[MoneyKind][number];

export type MoneyChange =
  | { type: "add"; kind: MoneyKind; row: MoneyRow }
  | { type: "update"; kind: MoneyKind; id: string; changes: Partial<MoneyRow> }
  | { type: "remove"; kind: MoneyKind; id: string };

/** A change the server does not have yet. */
export interface PendingMoneyChange {
  id: string;
  change: MoneyChange;
  /** Why the server refused it. It then waits for the user to try again or discard it. */
  error?: string;
}
