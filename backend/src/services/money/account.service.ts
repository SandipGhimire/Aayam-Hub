import type { moneyAccounts } from "../../db/schema.ts";
import type { CreateAccountInput, UpdateAccountInput } from "../../schemas/money.schema.ts";
import type { FieldErrors } from "../../utils/httpError.ts";
import { assertAccountsNonNegative } from "./balance.ts";
import { accountStore, assertNoErrors, type Fields } from "./store.ts";
import { assertUnused, hasSubscriptions, isUsed } from "./usage.ts";

function check({ currency, openingBalance, openingPrice }: Fields<typeof moneyAccounts>): void {
    const errors: FieldErrors = {};
    if (openingBalance < 0) errors.openingBalance = ["An account can't start below zero."];
    if (currency === "NPR" && openingPrice !== null) errors.openingPrice = ["Only dollar accounts have a price."];
    assertNoErrors(errors);
}

export const listAccounts = (userId: string) => accountStore.list(userId);

export const getAccount = (userId: string, id: string) => accountStore.get(userId, id);

export function createAccount(userId: string, input: CreateAccountInput) {
    return accountStore.create(userId, input, () => check(input));
}

export function updateAccount(userId: string, id: string, changes: UpdateAccountInput) {
    return accountStore.update(userId, id, changes, (next, current) => {
        check(next);
        if (next.currency !== current.currency && (isUsed(userId, "account", id) || hasSubscriptions(userId, "account", id))) {
            assertNoErrors({ currency: ["This account is in use, so its currency can't change."] });
        }
        if (next.openingBalance < current.openingBalance) {
            assertAccountsNonNegative(userId, [id], {
                openingBalances: new Map([[id, next.openingBalance]]),
                field: "openingBalance",
            });
        }
    });
}

export function deleteAccount(userId: string, id: string): void {
    accountStore.remove(userId, id, () => assertUnused(userId, "account", id));
}
