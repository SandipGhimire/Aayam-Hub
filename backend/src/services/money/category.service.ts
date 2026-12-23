import { eq } from "drizzle-orm";
import { db } from "../../config/db.ts";
import { DEFAULT_CATEGORIES } from "../../db/defaultCategories.ts";
import { moneyCategories } from "../../db/schema.ts";
import type { CreateCategoryInput, UpdateCategoryInput } from "../../schemas/money.schema.ts";
import { categoryStore, inTransaction } from "./store.ts";
import { assertUnused } from "./usage.ts";

/** Adds the default categories for a user who never had any. Deleted ones count, so they don't come back. */
export function ensureCategories(userId: string): void {
    inTransaction(() => {
        if (!hasAny(userId)) addMissingCategories(userId);
    });
}

/** Adds the default categories that the user never had, and returns how many. Deleted ones stay deleted. */
export function addMissingCategories(userId: string): number {
    return inTransaction(() => {
        const known = db
            .select({ kind: moneyCategories.kind, name: moneyCategories.name })
            .from(moneyCategories)
            .where(eq(moneyCategories.userId, userId))
            .all();
        const keyOf = ({ kind, name }: { kind: string; name: string }) => `${kind}:${name.toLowerCase()}`;
        const keys = new Set(known.map(keyOf));
        const missing = DEFAULT_CATEGORIES.filter((category) => !keys.has(keyOf(category)));
        for (const category of missing) createCategory(userId, { ...category, archived: false });
        return missing.length;
    });
}

const hasAny = (userId: string) =>
    db
        .select({ id: moneyCategories.id })
        .from(moneyCategories)
        .where(eq(moneyCategories.userId, userId))
        .limit(1)
        .get() !== undefined;

export function listCategories(userId: string) {
    ensureCategories(userId);
    return categoryStore.list(userId);
}

export const getCategory = (userId: string, id: string) => categoryStore.get(userId, id);

export const createCategory = (userId: string, input: CreateCategoryInput) => categoryStore.create(userId, input);

export const updateCategory = (userId: string, id: string, changes: UpdateCategoryInput) =>
    categoryStore.update(userId, id, changes);

export function deleteCategory(userId: string, id: string): void {
    categoryStore.remove(userId, id, () => assertUnused(userId, "category", id));
}
