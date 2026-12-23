import { and, asc, eq, lte } from "drizzle-orm";
import { moneySubscriptions } from "../../db/schema.ts";
import type {
    CreateSubscriptionInput,
    SubscriptionQuery,
    UpdateSubscriptionInput,
} from "../../schemas/money.schema.ts";
import type { FieldErrors } from "../../utils/httpError.ts";
import { accountStore, assertNoErrors, categoryStore, subscriptionStore, type Fields } from "./store.ts";
import { assertUnused } from "./usage.ts";

type SubscriptionFields = Fields<typeof moneySubscriptions>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day to start reminding when the user did not choose one. */
const alertDateOf = (renewDate: string, remindDays: number) =>
    new Date(Date.parse(renewDate) - remindDays * DAY_MS).toISOString().slice(0, 10);

function check(userId: string, { accountId, categoryId, currency, renewDate, alertDate }: SubscriptionFields): void {
    const errors: FieldErrors = {};
    const account = accountId ? accountStore.find(userId, accountId) : undefined;
    if (accountId && !account) errors.accountId = ["This account does not exist."];
    if (account && account.currency !== currency) errors.accountId = ["Choose an account with the same currency."];
    const category = categoryStore.find(userId, categoryId);
    if (!category) errors.categoryId = ["This category does not exist."];
    else if (category.kind !== "expense") errors.categoryId = ["Choose an expense category."];
    if (alertDate > renewDate) errors.alertDate = ["The reminder must come before the renewal."];
    assertNoErrors(errors);
}

/**
 * The next renewal first. With `alertBy`, only active ones whose reminder starts on or before that day. That is
 * what a job that sends notifications needs.
 */
export function listSubscriptions(userId: string, { alertBy }: SubscriptionQuery = {}) {
    return subscriptionStore.list(userId, {
        where: alertBy
            ? and(eq(moneySubscriptions.archived, false), lte(moneySubscriptions.alertDate, alertBy))
            : undefined,
        orderBy: [asc(moneySubscriptions.renewDate), asc(moneySubscriptions.id)],
    });
}

export const getSubscription = (userId: string, id: string) => subscriptionStore.get(userId, id);

export function createSubscription(userId: string, { alertDate, ...input }: CreateSubscriptionInput) {
    const fields = { ...input, alertDate: alertDate ?? alertDateOf(input.renewDate, input.remindDays) };
    return subscriptionStore.create(userId, fields, () => check(userId, fields));
}

/** A new renewal date or number of days moves the reminder too, unless the request sets it. */
export function updateSubscription(userId: string, id: string, changes: UpdateSubscriptionInput) {
    const { renewDate, remindDays, alertDate } = changes;
    let next = changes;
    if (alertDate === undefined && (renewDate !== undefined || remindDays !== undefined)) {
        const current = getSubscription(userId, id);
        next = {
            ...changes,
            alertDate: alertDateOf(renewDate ?? current.renewDate, remindDays ?? current.remindDays),
        };
    }
    return subscriptionStore.update(userId, id, next, (result) => check(userId, result));
}

export function deleteSubscription(userId: string, id: string): void {
    subscriptionStore.remove(userId, id, () => assertUnused(userId, "subscription", id));
}
