import { createAccount } from "../services/money/account.service.ts";
import { listChanges } from "../services/money/changes.service.ts";
import { createPerson } from "../services/money/person.service.ts";
import { createSubscription } from "../services/money/subscription.service.ts";
import { createTransaction } from "../services/money/transaction.service.ts";
import {
    createAccountSchema,
    createPersonSchema,
    createSubscriptionSchema,
    createTransactionSchema,
    type CreateTransactionInput,
} from "../schemas/money.schema.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Adds accounts, people, two subscriptions and a week of transactions. Returns `false` when the user has Money accounts already. */
export function seedMoney(userId: string): boolean {
    const { accounts, categories } = listChanges(userId, 0);
    if (accounts.length > 0) return false;

    const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
    const openingDate = daysAgo(10);
    const category = (name: string) => categories.find((item) => item.name === name)?.id;
    const account = (input: object) => createAccount(userId, createAccountSchema.parse({ openingDate, ...input })).id;
    const person = (input: object) => createPerson(userId, createPersonSchema.parse({ openingDate, ...input })).id;
    const add = (days: number, input: Partial<CreateTransactionInput>) =>
        createTransaction(userId, createTransactionSchema.parse({ date: daysAgo(days), ...input }));

    const cash = account({ name: "Cash", color: "#7fd6a4", type: "cash", currency: "NPR", openingBalance: 6000 });
    const bank = account({ name: "Bank", color: "#7ec1f0", type: "bank", currency: "NPR", openingBalance: 60_000 });
    const secondBank = account({ name: "Second bank", color: "#c4a1f5", type: "bank", currency: "NPR", openingBalance: 25_000 });
    const wallet = account({ name: "Dollar wallet", color: "#f0b429", type: "wallet", currency: "USD" });
    const [ram, shop] = [person({ name: "Ram", openingBalance: 2000 }), person({ name: "Corner shop" })];

    const load = { type: "contra", accountId: bank, toAccountId: wallet, chargeFrom: "account" } as const;
    add(9, { type: "income", accountId: bank, amount: 80_000, categoryId: category("Salary"), note: "Salary" });
    add(8, { ...load, amount: 13_500, toAmount: 10_000, price: 13_500, charge: 200, note: "Dollar load" });
    add(6, { ...load, amount: 6900, toAmount: 5000, price: 13_800, charge: 100, note: "Dollar load" });
    const subscription = (input: object) =>
        createSubscription(userId, createSubscriptionSchema.parse({ categoryId: category("Subscriptions"), ...input })).id;
    const streaming = subscription({
        name: "Streaming",
        color: "#f58a8a",
        currency: "USD",
        amount: 1599,
        accountId: wallet,
        cycleCount: 1,
        cycleUnit: "month",
        renewDate: daysAgo(-25),
    });
    subscription({
        name: "Home internet",
        color: "#c4a1f5",
        currency: "NPR",
        amount: 1500,
        accountId: bank,
        categoryId: category("Internet"),
        cycleCount: 3,
        cycleUnit: "month",
        renewDate: daysAgo(-2),
        remindDays: 5,
    });
    add(5, {
        type: "expense",
        accountId: wallet,
        amount: 1599,
        categoryId: category("Subscriptions"),
        subscriptionId: streaming,
        note: "Streaming",
    });
    add(4, { type: "contra", accountId: bank, amount: 5000, toAccountId: cash, toAmount: 5000, note: "ATM" });
    add(4, { type: "contra", accountId: bank, amount: 10_000, toAccountId: secondBank, toAmount: 10_000, note: "Savings" });
    add(3, { type: "give", accountId: cash, personId: ram, amount: 5000, note: "Lent" });
    add(2, { type: "expense", personId: shop, amount: 1500, categoryId: category("Food"), note: "Groceries on credit" });
    add(1, { type: "expense", accountId: cash, amount: 1200, categoryId: category("Food"), note: "Dinner" });
    return true;
}
