import { and, desc, eq, gte, lte } from "drizzle-orm";
import { moneyTransactions } from "../../db/schema.ts";
import type { CreateTransactionInput, TransactionQuery, UpdateTransactionInput } from "../../schemas/money.schema.ts";
import type { FieldErrors } from "../../utils/httpError.ts";
import { assertAccountsNonNegative } from "./balance.ts";
import { accountStore, assertNoErrors, categoryStore, personStore, subscriptionStore, transactionStore, type Fields } from "./store.ts";
import { refersTo } from "./usage.ts";

type TransactionFields = Fields<typeof moneyTransactions>;

/** A price has two decimals and so does a dollar amount in cents. */
const PRICE_AND_CENTS = 100 * 100;

/** What `cents` are worth in whole rupees. */
const inRupees = (cents: number, price: number) => Math.round((cents * price) / PRICE_AND_CENTS);

/**
 * Checks that a transaction has what its type needs, and nothing else:
 *
 * - income, expense: a category, and an account. Not paid yet: a person instead of the account.
 * - contra: two of the user's own accounts, and maybe a charge.
 * - give, take: an account and a person.
 * - correction: an account or a person.
 *
 * Only an expense can belong to a subscription.
 */
function check(userId: string, transaction: TransactionFields): void {
    const { type, accountId, amount, toAccountId, toAmount, charge, chargeFrom, price, personId, categoryId, subscriptionId } =
        transaction;
    const errors: FieldErrors = {};
    const fail = (field: keyof TransactionFields, message: string) => (errors[field] ??= []).push(message);

    const account = accountId ? accountStore.find(userId, accountId) : undefined;
    const target = toAccountId ? accountStore.find(userId, toAccountId) : undefined;
    const category = categoryId ? categoryStore.find(userId, categoryId) : undefined;
    if (accountId && !account) fail("accountId", "This account does not exist.");
    if (toAccountId && !target) fail("toAccountId", "This account does not exist.");
    if (categoryId && !category) fail("categoryId", "This category does not exist.");
    if (personId && !personStore.find(userId, personId)) fail("personId", "This person does not exist.");
    if (subscriptionId && !subscriptionStore.find(userId, subscriptionId)) {
        fail("subscriptionId", "This subscription does not exist.");
    }
    // The rest would only repeat that something is missing.
    assertNoErrors(errors);

    const isContra = type === "contra";
    const isLoan = type === "give" || type === "take";
    const isIncomeOrExpense = type === "income" || type === "expense";

    const expect = (field: keyof TransactionFields, isNeeded: boolean, message: string) => {
        const isSet = transaction[field] !== null;
        if (isNeeded && !isSet) fail(field, message);
        if (!isNeeded && isSet) fail(field, `This is not used for: ${type}.`);
    };

    if (isContra || isLoan) {
        expect("accountId", true, "Choose an account.");
        expect("personId", isLoan, "Choose a person.");
    } else if (!accountId === !personId) {
        fail("accountId", "Choose either an account or a person.");
    }
    expect("categoryId", isIncomeOrExpense, "Choose a category.");
    if (isIncomeOrExpense && category && category.kind !== type) {
        fail("categoryId", `Choose a category for: ${type}.`);
    }

    if (subscriptionId && type !== "expense") fail("subscriptionId", `This is not used for: ${type}.`);

    if (type === "correction" ? amount === 0 : amount <= 0) fail("amount", "Enter an amount.");

    expect("toAccountId", isContra, "Choose the account it went to.");
    expect("toAmount", isContra, "Enter the amount that arrived.");
    if (isContra && accountId === toAccountId) fail("toAccountId", "Choose two different accounts.");
    if (toAmount !== null && toAmount <= 0) fail("toAmount", "Enter an amount.");

    if (!isContra && charge > 0) fail("charge", "Only a contra entry has a charge.");
    if ((charge > 0) !== (chargeFrom !== null)) fail("chargeFrom", "Choose which account pays the charge.");
    if (chargeFrom === "toAccount" && toAmount !== null && charge >= toAmount) {
        fail("charge", "The charge is more than what arrived.");
    }

    // Dollars that leave an account need no price: the app knows what they cost. People owe rupees.
    const isExchange = account !== undefined && target !== undefined && account.currency !== target.currency;
    const needsPrice = isExchange || (account?.currency === "USD" && (isLoan || type === "income"));
    expect("price", needsPrice, "Enter the price of a dollar.");

    if (isContra && account && target && toAmount !== null && !isExchange && amount !== toAmount) {
        fail("toAmount", "Both amounts must be the same.");
    }
    if (isExchange && toAmount !== null && price !== null) {
        const [rupees, cents] = account.currency === "NPR" ? [amount, toAmount] : [toAmount, amount];
        // Banks don't all round the same way, and a 2-decimal rate can be off by up to half a paisa per dollar.
        const tolerance = Math.max(1, Math.ceil(cents / 20_000));
        if (Math.abs(rupees - inRupees(cents, price)) > tolerance) fail("price", "The price does not match the two amounts.");
    }

    assertNoErrors(errors);
}

/** Newest first. A filter that is left out matches everything. */
export function listTransactions(userId: string, query: TransactionQuery) {
    const { type, accountId, personId, categoryId, subscriptionId, from, to, limit, offset } = query;
    return transactionStore.list(userId, {
        where: and(
            type && eq(moneyTransactions.type, type),
            accountId ? refersTo.account(accountId) : undefined,
            personId ? refersTo.person(personId) : undefined,
            categoryId ? refersTo.category(categoryId) : undefined,
            subscriptionId ? refersTo.subscription(subscriptionId) : undefined,
            from ? gte(moneyTransactions.date, from) : undefined,
            to ? lte(moneyTransactions.date, to) : undefined
        ),
        orderBy: [desc(moneyTransactions.date), desc(moneyTransactions.createdAt), desc(moneyTransactions.id)],
        limit,
        offset,
    });
}

export const getTransaction = (userId: string, id: string) => transactionStore.get(userId, id);

export function createTransaction(userId: string, input: CreateTransactionInput) {
    return transactionStore.create(userId, input, () => {
        check(userId, input);
        assertAccountsNonNegative(userId, [input.accountId, input.toAccountId], {
            upsert: { ...input, id: input.id ?? "__new__", createdAt: Number.MAX_SAFE_INTEGER },
            field: "amount",
        });
    });
}

/** The type can change too, as long as the result is complete. */
export function updateTransaction(userId: string, id: string, changes: UpdateTransactionInput) {
    return transactionStore.update(userId, id, changes, (next, current) => {
        check(userId, next);
        assertAccountsNonNegative(userId, [current.accountId, current.toAccountId, next.accountId, next.toAccountId], {
            upsert: next,
            field: "amount",
        });
    });
}

export function deleteTransaction(userId: string, id: string): void {
    transactionStore.remove(userId, id, () => {
        const current = transactionStore.get(userId, id);
        assertAccountsNonNegative(userId, [current.accountId, current.toAccountId], {
            removeId: id,
        });
    });
}
