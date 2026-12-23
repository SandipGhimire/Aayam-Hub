import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "../../config/db.ts";
import { moneySubscriptions as subscriptions, moneyTransactions as transactions } from "../../db/schema.ts";
import { HttpError } from "../../utils/httpError.ts";

/** Conditions for the transactions that refer to something. */
export const refersTo = {
    account: (id: string) => or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)),
    person: (id: string) => eq(transactions.personId, id),
    category: (id: string) => eq(transactions.categoryId, id),
    subscription: (id: string) => eq(transactions.subscriptionId, id),
};

type Used = keyof typeof refersTo;

/** Whether any transaction refers to it. */
export function isUsed(userId: string, what: Used, id: string): boolean {
    const found = db
        .select({ id: transactions.id })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt), refersTo[what](id)))
        .limit(1)
        .get();
    return found !== undefined;
}

/** Whether a subscription is paid from this account or in this category. */
export function hasSubscriptions(userId: string, what: Used, id: string): boolean {
    if (what !== "account" && what !== "category") return false;
    const column = what === "account" ? subscriptions.accountId : subscriptions.categoryId;
    const found = db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, userId), isNull(subscriptions.deletedAt), eq(column, id)))
        .limit(1)
        .get();
    return found !== undefined;
}

/** Deleting something in use would change past balances, so it can only be archived. */
export function assertUnused(userId: string, what: Used, id: string): void {
    if (isUsed(userId, what, id)) {
        const instead = what === "subscription" ? "Cancel" : "Archive";
        throw new HttpError(409, `This ${what} has transactions. ${instead} it instead.`);
    }
    if (hasSubscriptions(userId, what, id)) {
        throw new HttpError(409, `This ${what} has subscriptions. Archive it instead.`);
    }
}
