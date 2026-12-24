import { EMPTY_MONEY } from "@/core/lib/moneyData";
import type {
  MoneyAccount,
  MoneyCategory,
  MoneyData,
  MoneyPerson,
  MoneySubscription,
  MoneyTransaction,
} from "@/core/types/money/money.type";

export const moneyAccount = (id: string, changes: Partial<MoneyAccount> = {}): MoneyAccount => ({
  id,
  name: id,
  color: "#7ec1f0",
  type: "bank",
  currency: "NPR",
  openingBalance: 0,
  openingDate: "2026-01-01",
  openingPrice: null,
  archived: false,
  createdAt: 1,
  ...changes,
});

export const person = (id: string, changes: Partial<MoneyPerson> = {}): MoneyPerson => ({
  id,
  name: id,
  phone: "",
  note: "",
  openingBalance: 0,
  openingDate: "2026-01-01",
  dueDate: null,
  archived: false,
  createdAt: 1,
  ...changes,
});

export const category = (id: string, changes: Partial<MoneyCategory> = {}): MoneyCategory => ({
  id,
  name: id,
  kind: "expense",
  icon: "utensils",
  color: "#7ec1f0",
  archived: false,
  createdAt: 1,
  ...changes,
});

export const subscription = (id: string, changes: Partial<MoneySubscription> = {}): MoneySubscription => ({
  id,
  name: id,
  color: "#7ec1f0",
  currency: "NPR",
  amount: 1500,
  accountId: "Bank",
  categoryId: "Food",
  cycleCount: 1,
  cycleUnit: "month",
  renewDate: "2026-12-28",
  remindDays: 3,
  alertDate: "2026-12-25",
  note: "",
  archived: false,
  createdAt: 1,
  ...changes,
});

export const transaction = (id: string, changes: Partial<MoneyTransaction> = {}): MoneyTransaction => ({
  id,
  type: "expense",
  date: "2026-12-25",
  accountId: "Bank",
  amount: 100,
  toAccountId: null,
  toAmount: null,
  charge: 0,
  chargeFrom: null,
  price: null,
  personId: null,
  categoryId: "Food",
  subscriptionId: null,
  note: "",
  createdAt: 1,
  ...changes,
});

export const moneyData = (changes: Partial<MoneyData> = {}): MoneyData => ({ ...EMPTY_MONEY, ...changes });
