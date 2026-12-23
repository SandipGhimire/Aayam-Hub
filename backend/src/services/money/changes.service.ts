import { eq } from "drizzle-orm";
import { db } from "../../config/db.ts";
import { users } from "../../db/schema.ts";
import { ensureCategories } from "./category.service.ts";
import { accountStore, categoryStore, inTransaction, personStore, subscriptionStore, transactionStore } from "./store.ts";

/**
 * Everything that changed after a revision, and the revision to ask with next time. A device that has nothing
 * yet sends 0, and is not told about rows that were deleted before.
 */
export function listChanges(userId: string, after: number) {
    ensureCategories(userId);
    return inTransaction(() => {
        const user = db.select({ revision: users.moneyRevision }).from(users).where(eq(users.id, userId)).get();
        const accounts = accountStore.changedAfter(userId, after);
        const people = personStore.changedAfter(userId, after);
        const categories = categoryStore.changedAfter(userId, after);
        const subscriptions = subscriptionStore.changedAfter(userId, after);
        const transactions = transactionStore.changedAfter(userId, after);
        const deleted = [accounts, people, categories, subscriptions, transactions].flatMap(
            (changes) => changes.deleted
        );
        return {
            revision: user?.revision ?? 0,
            accounts: accounts.rows,
            people: people.rows,
            categories: categories.rows,
            subscriptions: subscriptions.rows,
            transactions: transactions.rows,
            deleted: after === 0 ? [] : deleted,
        };
    });
}
