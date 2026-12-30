import type { moneyTransactions } from "../../db/schema.ts";
import { HttpError } from "../../utils/httpError.ts";
import { accountStore, assertNoErrors, transactionStore, type Fields, type Public } from "./store.ts";
import { refersTo } from "./usage.ts";

type TransactionRow = Public<typeof moneyTransactions>;
type TransactionFields = Fields<typeof moneyTransactions>;

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const compareTransactions = (a: TransactionRow, b: TransactionRow) =>
    compareText(a.date, b.date) || a.createdAt - b.createdAt || compareText(a.id, b.id);

/** How `tx` changes the balance of `accountId`. */
function deltaFor(tx: TransactionFields, accountId: string): number {
    const { type, amount, toAmount, charge, chargeFrom } = tx;
    let delta = 0;
    if (tx.accountId === accountId) {
        if (type === "income" || type === "take" || type === "correction") delta += amount;
        else if (type === "expense" || type === "give") delta -= amount;
        else if (type === "contra") delta -= amount + (chargeFrom === "account" ? charge : 0);
    }
    if (tx.toAccountId === accountId && type === "contra") {
        delta += (toAmount ?? 0) - (chargeFrom === "toAccount" ? charge : 0);
    }
    return delta;
}

export interface BalanceCheckOptions {
    /** Account opening balance override (for account updates). */
    openingBalances?: ReadonlyMap<string, number>;
    /** Transaction to add or replace (matched by `id`). */
    upsert?: TransactionRow;
    /** Transaction id to exclude (for deletes). */
    removeId?: string;
    /** Field to attach the 422 error to; when omitted, throws a general 422 HttpError. */
    field?: string;
}

/**
 * Verifies that none of `accountIds` ever drops below zero at any point in its history.
 * Runs inside the same SQLite write transaction as the mutation.
 */
export function assertAccountsNonNegative(
    userId: string,
    accountIds: Iterable<string | null | undefined>,
    options: BalanceCheckOptions = {}
): void {
    const uniqueIds = new Set<string>();
    for (const id of accountIds) {
        if (id) uniqueIds.add(id);
    }

    for (const accountId of uniqueIds) {
        const account = accountStore.find(userId, accountId);
        if (!account) continue;

        const opening = options.openingBalances?.get(accountId) ?? account.openingBalance;
        const message = `${account.name} does not have enough balance.`;
        const fail = () => {
            if (options.field) assertNoErrors({ [options.field]: [message] });
            throw new HttpError(422, message);
        };

        if (opening < 0) fail();

        const rows = transactionStore
            .list(userId, { where: refersTo.account(accountId) })
            .filter((row) => row.id !== options.removeId && row.id !== options.upsert?.id);

        if (options.upsert && (options.upsert.accountId === accountId || options.upsert.toAccountId === accountId)) {
            rows.push(options.upsert);
        }

        rows.sort(compareTransactions);

        let balance = opening;
        for (const row of rows) {
            balance += deltaFor(row, accountId);
            if (balance < 0) fail();
        }
    }
}
