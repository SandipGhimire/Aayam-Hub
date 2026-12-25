import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { DEFAULT_CATEGORIES } from "../src/db/defaultCategories.ts";
import { startApi } from "./helpers.ts";

const { request, newUser } = await startApi();

const date = "2026-12-25";
const color = "#7ec1f0";
const bank = { name: "Bank", color, type: "bank", currency: "NPR", openingDate: date };
const dollars = { name: "Dollar wallet", color, type: "wallet", currency: "USD", openingDate: date };

/** A signed-in user with two rupee accounts, a dollar wallet, a person and the usual categories. */
async function setup() {
    const { accessToken } = await newUser();
    const call = (method: string, path = "", body?: unknown) => request(method, `/money${path}`, body, accessToken);
    const add = async (path: string, body: object) => {
        const reply = await call("POST", path, body);
        assert.equal(reply.status, 201, JSON.stringify(reply));
        return reply.data;
    };
    const getAll = async (after = 0) => (await call("GET", `?after=${after}`)).data;
    const { categories } = await getAll();
    const categoryId = (kind: string) => categories.find((item: any) => item.kind === kind).id as string;
    return {
        call,
        add,
        getAll,
        bankId: (await add("/accounts", { ...bank, openingBalance: 100_000 })).id as string,
        cashId: (await add("/accounts", { ...bank, name: "Cash", type: "cash", openingBalance: 50_000 })).id as string,
        dollarId: (await add("/accounts", { ...dollars, openingBalance: 50_000, openingPrice: 13_500 })).id as string,
        personId: (await add("/people", { name: "Ram", openingDate: date })).id as string,
        expenseId: categoryId("expense"),
        incomeId: categoryId("income"),
    };
}

type Setup = Awaited<ReturnType<typeof setup>>;

/** One valid transaction of every kind. */
const examples = (ids: Setup): Record<string, object> => ({
    income: { type: "income", accountId: ids.bankId, amount: 80_000, categoryId: ids.incomeId },
    "income in dollars": { type: "income", accountId: ids.dollarId, amount: 5000, price: 13_500, categoryId: ids.incomeId },
    expense: { type: "expense", accountId: ids.cashId, amount: 1200, categoryId: ids.expenseId },
    "expense in dollars": { type: "expense", accountId: ids.dollarId, amount: 1599, categoryId: ids.expenseId },
    "expense not paid yet": { type: "expense", personId: ids.personId, amount: 500, categoryId: ids.expenseId },
    contra: { type: "contra", accountId: ids.bankId, amount: 5000, toAccountId: ids.cashId, toAmount: 5000 },
    "contra with a charge": {
        type: "contra",
        accountId: ids.bankId,
        amount: 5000,
        toAccountId: ids.cashId,
        toAmount: 5000,
        charge: 10,
        chargeFrom: "account",
    },
    "dollar load": {
        type: "contra",
        accountId: ids.bankId,
        amount: 13_500,
        toAccountId: ids.dollarId,
        toAmount: 10_000,
        price: 13_500,
        charge: 200,
        chargeFrom: "account",
    },
    "dollar load, charge in dollars": {
        type: "contra",
        accountId: ids.bankId,
        amount: 13_500,
        toAccountId: ids.dollarId,
        toAmount: 10_000,
        price: 13_500,
        charge: 150,
        chargeFrom: "toAccount",
    },
    "dollars back to rupees": {
        type: "contra",
        accountId: ids.dollarId,
        amount: 5000,
        toAccountId: ids.bankId,
        toAmount: 6000,
        price: 12_000,
        charge: 1000,
        chargeFrom: "toAccount",
    },
    give: { type: "give", accountId: ids.cashId, personId: ids.personId, amount: 5000 },
    "give in dollars": { type: "give", accountId: ids.dollarId, personId: ids.personId, amount: 1000, price: 13_500 },
    take: { type: "take", accountId: ids.bankId, personId: ids.personId, amount: 2000 },
    "correction of an account": { type: "correction", accountId: ids.cashId, amount: -150 },
    "correction of a person": { type: "correction", personId: ids.personId, amount: 100 },
});

test("a new user gets the usual categories once", async () => {
    const { call, getAll } = await setup();
    const { categories } = await getAll();
    assert.equal(categories.length, DEFAULT_CATEGORIES.length);
    for (const { id } of categories) assert.equal((await call("DELETE", `/categories/${id}`)).status, 200);
    assert.deepEqual((await getAll()).categories, []);
});

test("every kind of transaction can be added and comes back the same", async () => {
    const ids = await setup();
    for (const [name, body] of Object.entries(examples(ids))) {
        const added = await ids.add("/transactions", { date, note: name, ...body });
        assert.deepEqual({ ...added, ...body }, added, name);
    }
    assert.equal((await ids.getAll()).transactions.length, Object.keys(examples(ids)).length);
});

test("money can move between any two of the user's own accounts", async () => {
    const ids = await setup();
    const { id: secondBankId } = await ids.add("/accounts", { ...bank, name: "Second bank" });
    const { id: secondDollarId } = await ids.add("/accounts", { ...dollars, name: "Dollar account" });
    const routes = [
        [ids.cashId, ids.bankId],
        [ids.bankId, ids.cashId],
        [ids.bankId, secondBankId],
        [ids.dollarId, secondDollarId],
    ];
    for (const [accountId, toAccountId] of routes) {
        const added = await ids.add("/transactions", {
            type: "contra",
            date,
            accountId,
            amount: 3000,
            toAccountId,
            toAmount: 3000,
        });
        assert.deepEqual([added.accountId, added.toAccountId, added.price], [accountId, toAccountId, null]);
    }
});

test("accounts and people have an opening balance that can be corrected", async () => {
    const { add, call } = await setup();
    const { id: accountId } = await add("/accounts", { ...bank, openingBalance: 60_000 });
    const owes = await add("/people", { name: "Sita", openingDate: date, openingBalance: 2500 });
    const isOwed = await add("/people", { name: "Shop", openingDate: date, openingBalance: -900 });
    assert.deepEqual([owes.openingBalance, isOwed.openingBalance], [2500, -900]);
    const { data } = await call("PATCH", `/accounts/${accountId}`, { openingBalance: 61_500 });
    assert.deepEqual([data.openingBalance, data.openingDate], [61_500, date]);
});

test("accounts, people and categories can be listed and opened", async () => {
    const { call, add, bankId, cashId, dollarId, personId, getAll } = await setup();
    await call("PATCH", `/accounts/${cashId}`, { archived: true });
    const gone = await add("/people", { name: "Gone", openingDate: date });
    await call("DELETE", `/people/${gone.id}`);

    const all = await getAll();
    for (const kind of ["accounts", "people", "categories"]) {
        const { status, data } = await call("GET", `/${kind}`);
        assert.deepEqual([status, data], [200, all[kind]]);
        assert.deepEqual((await call("GET", `/${kind}/${data[0].id}`)).data, data[0]);
    }
    const accounts = (await call("GET", "/accounts")).data;
    assert.deepEqual(accounts.map((item: any) => item.id).sort(), [bankId, cashId, dollarId].sort());
    assert.deepEqual((await call("GET", "/people")).data.map((item: any) => item.id), [personId]);
    assert.equal((await call("GET", `/people/${gone.id}`)).status, 404);
});

test("the list of categories is filled for a new user", async () => {
    const { accessToken } = await newUser();
    assert.equal((await request("GET", "/money/categories", undefined, accessToken)).data.length, DEFAULT_CATEGORIES.length);
});

test("transactions are listed newest first, with filters and pages", async () => {
    const ids = await setup();
    const { call, add, bankId, cashId, personId, expenseId } = ids;
    const { income, expense, contra, give } = examples(ids);
    const addOn = async (day: string, example: object | undefined) =>
        (await add("/transactions", { ...example, date: day })).id as string;
    const given = await addOn("2026-12-20", give);
    const paid = await addOn("2026-12-23", income);
    const moved = await addOn("2026-12-22", contra);
    const spent = await addOn("2026-12-21", expense);
    const deleted = await addOn("2026-12-24", expense);
    await call("DELETE", `/transactions/${deleted}`);

    const list = async (query: string) => {
        const { status, data } = await call("GET", `/transactions${query}`);
        assert.equal(status, 200);
        return data.map((item: any) => item.id);
    };
    assert.deepEqual(await list(""), [paid, moved, spent, given]);
    assert.deepEqual(await list("?type=income"), [paid]);
    assert.deepEqual(await list(`?accountId=${cashId}`), [moved, spent, given]);
    assert.deepEqual(await list(`?accountId=${bankId}`), [paid, moved]);
    assert.deepEqual(await list(`?personId=${personId}`), [given]);
    assert.deepEqual(await list(`?categoryId=${expenseId}`), [spent]);
    assert.deepEqual(await list("?from=2026-12-21&to=2026-12-22"), [moved, spent]);
    assert.deepEqual(await list(`?accountId=${cashId}&type=give`), [given]);
    assert.deepEqual(await list("?limit=2"), [paid, moved]);
    assert.deepEqual(await list("?limit=2&offset=2"), [spent, given]);
    assert.equal((await call("GET", `/transactions/${spent}`)).data.amount, 1200);

    for (const query of ["?type=other", "?limit=0", "?limit=201", "?from=yesterday", "?acountId=1"]) {
        assert.equal((await call("GET", `/transactions${query}`)).status, 422, query);
    }
});

test("a transaction must fit its type", async () => {
    const ids = await setup();
    const all = examples(ids);
    const wrong: [string, object, string][] = [
        ["expense", { categoryId: null }, "categoryId"],
        ["expense", { categoryId: ids.incomeId }, "categoryId"],
        ["expense", { accountId: null }, "accountId"],
        ["expense", { personId: ids.personId }, "accountId"],
        ["expense", { amount: 0 }, "amount"],
        ["expense", { amount: -5 }, "amount"],
        ["expense", { amount: 12.5 }, "amount"],
        ["expense", { price: 13_500 }, "price"],
        ["expense", { charge: 5, chargeFrom: "account" }, "charge"],
        ["expense", { toAccountId: ids.bankId }, "toAccountId"],
        ["expense", { date: "2083-13-40" }, "date"],
        ["expense", { date: "2083-09-10" }, "date"],
        ["income in dollars", { price: null }, "price"],
        ["give", { personId: null }, "personId"],
        ["give", { categoryId: ids.expenseId }, "categoryId"],
        ["give in dollars", { price: null }, "price"],
        ["contra", { toAccountId: ids.bankId }, "toAccountId"],
        ["contra", { toAccountId: null }, "toAccountId"],
        ["contra", { toAmount: 4000 }, "toAmount"],
        ["contra", { personId: ids.personId }, "personId"],
        ["contra", { charge: 10 }, "chargeFrom"],
        ["contra", { chargeFrom: "account" }, "chargeFrom"],
        ["dollar load", { price: null }, "price"],
        ["dollar load", { price: 13_600 }, "price"],
        ["dollar load, charge in dollars", { charge: 10_000 }, "charge"],
        ["correction of an account", { amount: 0 }, "amount"],
        ["correction of an account", { personId: ids.personId }, "accountId"],
        ["expense", { accountId: randomUUID() }, "accountId"],
    ];
    for (const [name, change, field] of wrong) {
        const reply = await ids.call("POST", "/transactions", { date, ...all[name], ...change });
        const context = `${name} with ${JSON.stringify(change)}: ${JSON.stringify(reply)}`;
        assert.equal(reply.status, 422, context);
        assert.ok(reply.errors[field], context);
    }
    assert.deepEqual((await ids.getAll()).transactions, []);
});

test("a price may be one rupee off after rounding", async () => {
    const ids = await setup();
    // $15.99 at 137.25 is 2194.63 rupees.
    const load = { ...examples(ids)["dollar load"], date, toAmount: 1599, price: 13_725 };
    const statuses = [];
    for (const amount of [2193, 2194, 2195, 2196, 2197]) {
        statuses.push((await ids.call("POST", "/transactions", { ...load, amount })).status);
    }
    assert.deepEqual(statuses, [422, 201, 201, 201, 422]);
});

test("a changed transaction is checked as a whole", async () => {
    const ids = await setup();
    const { id } = await ids.add("/transactions", { date, ...examples(ids).expense });
    const change = (body: object) => ids.call("PATCH", `/transactions/${id}`, body);

    assert.equal((await change({ amount: 1500, note: "Dinner" })).data.amount, 1500);
    assert.equal((await change({ type: "give" })).status, 422);
    assert.equal((await change({ type: "give", categoryId: null, personId: ids.personId })).status, 200);
    assert.equal((await change({ accountId: ids.dollarId })).status, 422);
    assert.equal((await change({})).status, 422);
    const [stored] = (await ids.getAll()).transactions;
    assert.deepEqual([stored.type, stored.amount, stored.accountId], ["give", 1500, ids.cashId]);
});

test("what is in use can be archived but not deleted", async () => {
    const ids = await setup();
    const paid = await ids.add("/transactions", { date, ...examples(ids)["dollar load"] });
    const owed = await ids.add("/transactions", { date, ...examples(ids)["expense not paid yet"] });
    const used = [
        `/accounts/${ids.bankId}`,
        `/accounts/${ids.dollarId}`,
        `/people/${ids.personId}`,
        `/categories/${ids.expenseId}`,
    ];
    for (const path of used) {
        assert.equal((await ids.call("DELETE", path)).status, 409, path);
        assert.equal((await ids.call("PATCH", path, { archived: true })).data.archived, true, path);
    }
    for (const { id } of [paid, owed]) await ids.call("DELETE", `/transactions/${id}`);
    for (const path of used) assert.equal((await ids.call("DELETE", path)).status, 200, path);
});

test("accounts keep a currency and price that fit", async () => {
    const ids = await setup();
    const add = async (body: object) => (await ids.call("POST", "/accounts", body)).status;
    assert.equal(await add({ ...dollars, openingBalance: 5000 }), 201);
    assert.equal(await add({ ...dollars, openingBalance: 5000, openingPrice: 13_500 }), 201);
    assert.equal(await add({ ...bank, openingPrice: 13_500 }), 422);
    assert.equal(await add({ ...bank, openingBalance: -500 }), 422);

    assert.equal((await ids.call("PATCH", `/accounts/${ids.cashId}`, { currency: "USD" })).status, 200);
    await ids.add("/transactions", { date, ...examples(ids).income });
    const refused = await ids.call("PATCH", `/accounts/${ids.bankId}`, { currency: "USD" });
    assert.equal(refused.status, 422);
    assert.ok(refused.errors.currency);
});

test("accounts can never go below zero", async () => {
    const ids = await setup();
    const { id: emptyId } = await ids.add("/accounts", { ...bank, name: "Empty", openingBalance: 1000 });
    const { id: otherId } = await ids.add("/accounts", { ...bank, name: "Other", openingBalance: 0 });
    const addTx = (body: object) => ids.call("POST", "/transactions", { date, ...body });

    // Expense, give, contra (with charge), and negative correction cannot exceed available balance.
    assert.equal((await addTx({ type: "expense", accountId: emptyId, amount: 1001, categoryId: ids.expenseId })).status, 422);
    assert.equal((await addTx({ type: "give", accountId: emptyId, personId: ids.personId, amount: 1001 })).status, 422);
    assert.equal(
        (
            await addTx({
                type: "contra",
                accountId: emptyId,
                toAccountId: otherId,
                amount: 1000,
                toAmount: 1000,
                charge: 1,
                chargeFrom: "account",
            })
        ).status,
        422
    );
    assert.equal((await addTx({ type: "correction", accountId: emptyId, amount: -1001 })).status, 422);

    // Spending down to exactly zero is allowed.
    const spent = await ids.add("/transactions", {
        type: "expense",
        date,
        accountId: emptyId,
        amount: 1000,
        categoryId: ids.expenseId,
    });

    // Lowering opening balance below what transactions need is refused.
    assert.equal((await ids.call("PATCH", `/accounts/${emptyId}`, { openingBalance: 999 })).status, 422);

    // Back-dated expense before an income is refused.
    const funded = await ids.add("/transactions", {
        type: "income",
        date: "2026-12-26",
        accountId: emptyId,
        amount: 500,
        categoryId: ids.incomeId,
    });
    assert.equal(
        (
            await ids.call("POST", "/transactions", {
                type: "expense",
                date: "2026-12-25",
                accountId: emptyId,
                amount: 100,
                categoryId: ids.expenseId,
            })
        ).status,
        422
    );

    // Spending after the income works, but deleting or shrinking that income is then refused.
    await ids.add("/transactions", {
        type: "expense",
        date: "2026-12-27",
        accountId: emptyId,
        amount: 400,
        categoryId: ids.expenseId,
    });
    assert.equal((await ids.call("DELETE", `/transactions/${funded.id}`)).status, 422);
    assert.equal((await ids.call("PATCH", `/transactions/${funded.id}`, { amount: 300 })).status, 422);
    assert.equal((await ids.call("PATCH", `/transactions/${spent.id}`, { amount: 1100 })).status, 422);
});

test("a category's kind is fixed", async () => {
    const { call, expenseId } = await setup();
    assert.equal((await call("PATCH", `/categories/${expenseId}`, { kind: "income" })).status, 422);
    assert.equal((await call("PATCH", `/categories/${expenseId}`, { name: "Meals" })).data.name, "Meals");
});

test("a device only gets what changed after its last sync", async () => {
    const ids = await setup();
    const first = await ids.getAll();
    assert.deepEqual([first.accounts.length, first.people.length], [3, 1]);

    const nothing = { accounts: [], people: [], categories: [], subscriptions: [], transactions: [], deleted: [] };
    assert.deepEqual(await ids.getAll(first.revision), { revision: first.revision, ...nothing });

    const kept = await ids.add("/transactions", { date, ...examples(ids).expense });
    const gone = await ids.add("/transactions", { date, ...examples(ids).income });
    const second = await ids.getAll(first.revision);
    assert.deepEqual(second.transactions.map((item: any) => item.id).sort(), [kept.id, gone.id].sort());

    await ids.call("DELETE", `/transactions/${gone.id}`);
    const { data: renamed } = await ids.call("PATCH", `/accounts/${ids.cashId}`, { name: "Pocket" });
    const third = await ids.getAll(second.revision);
    assert.ok(third.revision > second.revision);
    assert.deepEqual(third, { ...nothing, revision: third.revision, accounts: [renamed], deleted: [gone.id] });

    // A new device has no use for the ids of deleted rows.
    assert.deepEqual((await ids.getAll()).deleted, []);
    assert.equal((await ids.call("GET", "?after=soon")).status, 422);
});

test("a refused change does not count as one", async () => {
    const ids = await setup();
    const { revision } = await ids.getAll();
    await ids.call("POST", "/transactions", { date, ...examples(ids).expense, amount: 0 });
    await ids.call("PATCH", `/transactions/${randomUUID()}`, { amount: 1 });
    assert.equal((await ids.getAll()).revision, revision);
});

test("sending the same requests twice changes nothing", async () => {
    const ids = await setup();
    const body = { id: randomUUID(), date, ...examples(ids).expense };
    const first = await ids.add("/transactions", body);
    const { revision } = await ids.getAll();
    assert.deepEqual(await ids.add("/transactions", body), first);
    assert.equal((await ids.getAll()).revision, revision);

    // The app and its background job can both send an entry that was added and deleted offline.
    assert.equal((await ids.call("DELETE", `/transactions/${body.id}`)).status, 200);
    assert.equal((await ids.call("POST", "/transactions", body)).status, 410);
    assert.equal((await ids.call("DELETE", `/transactions/${body.id}`)).status, 404);
    assert.deepEqual((await ids.getAll()).transactions, []);
});

test("another user's records look like they do not exist", async () => {
    const [owner, other] = [await setup(), await setup()];
    const entry = await owner.add("/transactions", { date, ...examples(owner).expense });
    const before = await owner.getAll();

    const paths = [
        `/accounts/${owner.bankId}`,
        `/people/${owner.personId}`,
        `/categories/${owner.expenseId}`,
        `/transactions/${entry.id}`,
    ];
    for (const path of paths) {
        const change = path.startsWith("/transactions") ? { note: "Taken" } : { name: "Taken" };
        assert.equal((await other.call("GET", path)).status, 404, path);
        assert.equal((await other.call("PATCH", path, change)).status, 404, path);
        assert.equal((await other.call("DELETE", path)).status, 404, path);
    }
    assert.equal((await other.call("POST", "/accounts", { ...bank, id: owner.bankId })).status, 404);
    for (const change of [{ accountId: owner.cashId }, { categoryId: owner.expenseId }]) {
        const reply = await other.call("POST", "/transactions", { date, ...examples(other).expense, ...change });
        assert.equal(reply.status, 422);
    }
    assert.deepEqual(await owner.getAll(), before);
    assert.deepEqual((await other.getAll()).transactions, []);
    for (const query of ["", `?accountId=${owner.cashId}`]) {
        assert.deepEqual((await other.call("GET", `/transactions${query}`)).data, []);
    }
});

test("Money needs a sign-in", async () => {
    assert.equal((await request("GET", "/money")).status, 401);
    assert.equal((await request("GET", "/money/accounts")).status, 401);
    assert.equal((await request("POST", "/money/transactions", {})).status, 401);
});

/** A monthly subscription, paid from the bank. */
const subscriptionOf = (ids: Setup, changes: object = {}) => ({
    name: "Internet",
    color,
    currency: "NPR",
    amount: 1500,
    accountId: ids.bankId,
    categoryId: ids.expenseId,
    cycleCount: 1,
    cycleUnit: "month",
    renewDate: "2027-01-10",
    ...changes,
});

test("a reminder follows the renewal, until the user chooses a day", async () => {
    const ids = await setup();
    const added = await ids.add("/subscriptions", subscriptionOf(ids));
    assert.equal(added.remindDays, 3);
    assert.equal(added.alertDate, "2027-01-07");
    const path = `/subscriptions/${added.id}`;
    const change = async (body: object) => (await ids.call("PATCH", path, body)).data.alertDate;
    assert.equal(await change({ remindDays: 10 }), "2026-12-31");
    assert.equal(await change({ renewDate: "2027-02-10" }), "2027-01-31");
    assert.equal(await change({ alertDate: "2027-02-01" }), "2027-02-01");
    assert.equal(await change({ amount: 1600 }), "2027-02-01");
    assert.equal((await ids.call("PATCH", path, { alertDate: "2027-02-11" })).status, 422);
});

test("a job can ask which subscriptions need a reminder", async () => {
    const ids = await setup();
    const names = async (day: string) =>
        (await ids.call("GET", `/subscriptions?alertBy=${day}`)).data.map((item: any) => item.name);
    await ids.add("/subscriptions", subscriptionOf(ids, { name: "Later", renewDate: "2027-03-01" }));
    await ids.add("/subscriptions", subscriptionOf(ids, { name: "Soon" }));
    await ids.add("/subscriptions", subscriptionOf(ids, { name: "Cancelled", archived: true }));
    assert.deepEqual(await names("2027-01-06"), []);
    assert.deepEqual(await names("2027-01-07"), ["Soon"]);
    assert.deepEqual(await names("2027-02-26"), ["Soon", "Later"]);
    assert.equal((await ids.call("GET", "/subscriptions")).data.length, 3);
    assert.equal((await ids.call("GET", "/subscriptions?alertBy=soon")).status, 422);
});

test("a subscription needs a matching account and an expense category", async () => {
    const ids = await setup();
    const cases: [object, string][] = [
        [{ accountId: ids.dollarId }, "accountId"],
        [{ accountId: randomUUID() }, "accountId"],
        [{ categoryId: ids.incomeId }, "categoryId"],
        [{ amount: 0 }, "amount"],
        [{ cycleCount: 0 }, "cycleCount"],
        [{ remindDays: 400 }, "remindDays"],
        [{ cycleUnit: "decade" }, "cycleUnit"],
    ];
    for (const [changes, field] of cases) {
        const reply = await ids.call("POST", "/subscriptions", subscriptionOf(ids, changes));
        assert.equal(reply.status, 422, field);
        assert.deepEqual(Object.keys(reply.errors), [field]);
    }
    await ids.add("/subscriptions", subscriptionOf(ids, { accountId: null }));
});

test("a renewal is an expense of its subscription, and keeps it from being deleted", async () => {
    const ids = await setup();
    const { id: subscriptionId } = await ids.add("/subscriptions", subscriptionOf(ids));
    const { id: accountId } = await ids.add("/accounts", { ...bank, name: "Card" });
    const { id: unused } = await ids.add("/subscriptions", subscriptionOf(ids, { accountId }));
    const expense = { type: "expense", date, accountId: ids.bankId, amount: 1500, categoryId: ids.expenseId, subscriptionId };
    const { id } = await ids.add("/transactions", expense);
    const income = { ...expense, type: "income", categoryId: ids.incomeId };
    assert.equal((await ids.call("POST", "/transactions", income)).status, 422);
    assert.equal((await ids.call("POST", "/transactions", { ...expense, subscriptionId: randomUUID() })).status, 422);
    const found = (await ids.call("GET", `/transactions?subscriptionId=${subscriptionId}`)).data;
    assert.deepEqual(found.map((item: any) => item.id), [id]);

    assert.equal((await ids.call("DELETE", `/subscriptions/${subscriptionId}`)).status, 409);
    assert.equal((await ids.call("DELETE", `/accounts/${accountId}`)).status, 409);
    assert.equal((await ids.call("PATCH", `/accounts/${accountId}`, { currency: "USD" })).status, 422);

    const { revision, subscriptions } = await ids.getAll();
    assert.equal(subscriptions.length, 2);
    assert.equal((await ids.call("DELETE", `/subscriptions/${unused}`)).status, 200);
    assert.deepEqual((await ids.getAll(revision)).deleted, [unused]);
    assert.equal((await ids.call("DELETE", `/accounts/${accountId}`)).status, 200);
});

test("another user's subscriptions look like they do not exist", async () => {
    const [owner, other] = [await setup(), await setup()];
    const { id } = await owner.add("/subscriptions", subscriptionOf(owner));
    assert.equal((await other.call("GET", `/subscriptions/${id}`)).status, 404);
    assert.equal((await other.call("PATCH", `/subscriptions/${id}`, { amount: 1 })).status, 404);
    assert.equal((await other.call("DELETE", `/subscriptions/${id}`)).status, 404);
    assert.deepEqual((await other.call("GET", "/subscriptions")).data, []);
});
