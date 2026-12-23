import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNull, sql, type SQL } from "drizzle-orm";
import { db } from "../../config/db.ts";
import {
    moneyAccounts,
    moneyCategories,
    moneyPeople,
    moneySubscriptions,
    moneyTransactions,
    users,
} from "../../db/schema.ts";
import { HttpError, type FieldErrors } from "../../utils/httpError.ts";

type MoneyTable =
    | typeof moneyAccounts
    | typeof moneyPeople
    | typeof moneyCategories
    | typeof moneySubscriptions
    | typeof moneyTransactions;
type InternalField = "userId" | "revision" | "deletedAt";

/** A row as the app sees it. */
export type Public<T extends MoneyTable> = Omit<T["$inferSelect"], InternalField>;
/** What a request can set. */
export type Fields<T extends MoneyTable> = Omit<Public<T>, "id" | "createdAt">;

export interface ListOptions {
    where?: SQL;
    /** Oldest first when left out. */
    orderBy?: SQL[];
    limit?: number;
    offset?: number;
}

/** Refuses a request when any field has a message. */
export function assertNoErrors(errors: FieldErrors): void {
    if (Object.keys(errors).length > 0) throw new HttpError(422, "Check the highlighted fields.", errors);
}

/**
 * The next number for a change. Numbers only go up, so a device that asks for everything after the last number
 * it saw misses nothing.
 */
function nextRevision(userId: string): number {
    const user = db
        .update(users)
        .set({ moneyRevision: sql`${users.moneyRevision} + 1` })
        .where(eq(users.id, userId))
        .returning({ revision: users.moneyRevision })
        .get();
    if (!user) throw new HttpError(401, "Please sign in.");
    return user.revision;
}

/** Runs checks and writes as one unit, so that a failure leaves nothing behind. */
export const inTransaction = <R>(work: () => R): R => db.transaction(work, { behavior: "immediate" });

/** Reading and writing one Money table, always for one user. `label` is used in messages, such as "Account". */
export function createStore<T extends MoneyTable>(table: T, label: string) {
    type Row = T["$inferSelect"];
    // Drizzle can't infer queries on a table that is a type parameter. All of them have the columns used here.
    const columns = table as unknown as typeof moneyAccounts;

    const owned = (userId: string, id: string) => and(eq(columns.id, id), eq(columns.userId, userId));

    function toPublic(row: Row): Public<T> {
        const { userId: _userId, revision: _revision, deletedAt: _deletedAt, ...rest } = row;
        return rest as Public<T>;
    }

    /** The row, or `undefined` when it is deleted, belongs to someone else or was never there. */
    function find(userId: string, id: string): Public<T> | undefined {
        const row = db
            .select()
            .from(columns)
            .where(and(owned(userId, id), isNull(columns.deletedAt)))
            .get();
        return row && toPublic(row as Row);
    }

    function get(userId: string, id: string): Public<T> {
        const row = find(userId, id);
        if (!row) throw new HttpError(404, `${label} not found.`);
        return row;
    }

    /** The user's rows, archived ones included. */
    function list(userId: string, { where, orderBy, limit, offset }: ListOptions = {}): Public<T>[] {
        const query = db
            .select()
            .from(columns)
            .where(and(eq(columns.userId, userId), isNull(columns.deletedAt), where))
            .orderBy(...(orderBy ?? [asc(columns.createdAt), asc(columns.id)]))
            .$dynamic();
        if (limit !== undefined) query.limit(limit).offset(offset ?? 0);
        return (query.all() as Row[]).map(toPublic);
    }

    /**
     * Adds a row after `check` accepted it. An id that is already there means a repeated request, so nothing is
     * added again. If it was deleted meanwhile, 410 tells the app that there is nothing left to send.
     */
    function create(userId: string, { id = randomUUID(), ...fields }: Fields<T> & { id?: string }, check?: () => void) {
        return inTransaction(() => {
            const existing = db.select().from(columns).where(eq(columns.id, id)).get();
            if (existing) {
                if (existing.userId === userId && existing.deletedAt) {
                    throw new HttpError(410, `${label} was deleted.`);
                }
                return get(userId, id);
            }
            check?.();
            const row = { ...fields, id, userId, revision: nextRevision(userId) };
            db.insert(columns).values(row as unknown as typeof moneyAccounts.$inferInsert).run();
            return get(userId, id);
        });
    }

    /** Changes a row after `check` accepted the result. */
    function update(
        userId: string,
        id: string,
        changes: Partial<Fields<T>>,
        check?: (next: Public<T>, current: Public<T>) => void
    ): Public<T> {
        return inTransaction(() => {
            const current = get(userId, id);
            check?.({ ...current, ...changes }, current);
            db.update(columns)
                .set({ ...changes, revision: nextRevision(userId) })
                .where(owned(userId, id))
                .run();
            return get(userId, id);
        });
    }

    function remove(userId: string, id: string, check?: () => void): void {
        inTransaction(() => {
            get(userId, id);
            check?.();
            db.update(columns)
                .set({ deletedAt: Date.now(), revision: nextRevision(userId) })
                .where(owned(userId, id))
                .run();
        });
    }

    /** What changed after a revision, and the ids of what was deleted. */
    function changedAfter(userId: string, revision: number): { rows: Public<T>[]; deleted: string[] } {
        const found = db
            .select()
            .from(columns)
            .where(and(eq(columns.userId, userId), gt(columns.revision, revision)))
            .orderBy(asc(columns.createdAt), asc(columns.id))
            .all() as Row[];
        return {
            rows: found.filter((row) => !row.deletedAt).map(toPublic),
            deleted: found.filter((row) => row.deletedAt).map((row) => row.id),
        };
    }

    return { find, get, list, create, update, remove, changedAfter };
}

export const accountStore = createStore(moneyAccounts, "Account");
export const personStore = createStore(moneyPeople, "Person");
export const categoryStore = createStore(moneyCategories, "Category");
export const subscriptionStore = createStore(moneySubscriptions, "Subscription");
export const transactionStore = createStore(moneyTransactions, "Transaction");
