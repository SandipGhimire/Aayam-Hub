import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { authAccounts } from "../src/db/schema.ts";
import { startApi } from "./helpers.ts";

const { db, request, newUser } = await startApi();

/** A signed-in user with shortcuts for calling the API, and the id of their first workspace. */
async function setup() {
    const { accessToken } = await newUser();
    const call = (method: string, path = "", body?: unknown) =>
        request(method, `/authenticator${path}`, body, accessToken);
    const getAll = async () => (await call("GET")).data;
    const add = async (path: string, body: object) => {
        const reply = await call("POST", path, body);
        assert.equal(reply.status, 201, JSON.stringify(reply));
        return reply.data;
    };
    return { call, getAll, add, workspaceId: (await getAll()).workspaces[0].id as string };
}

const gitHub = { name: "GitHub", username: "me", secret: "JBSWY3DPEHPK3PXP" };
const work = { name: "Work", color: "#f0b429" };
const stored = (id: string) => db.select().from(authAccounts).where(eq(authAccounts.id, id)).get();

test("a new user has one empty workspace", async () => {
    const { workspaces, accounts } = await (await setup()).getAll();
    assert.deepEqual(workspaces.map((item: any) => item.name), ["Default"]);
    assert.deepEqual(accounts, []);
});

test("workspaces can be added, changed and deleted", async () => {
    const { call, add, getAll } = await setup();
    const { id } = await add("/workspaces", work);
    const { data } = await call("PATCH", `/workspaces/${id}`, { name: "Office" });
    assert.deepEqual([data.name, data.color], ["Office", work.color]);
    assert.equal((await call("DELETE", `/workspaces/${id}`)).status, 200);
    assert.equal((await getAll()).workspaces.length, 1);
});

test("accounts get defaults and a cleaned secret", async () => {
    const { add, getAll, workspaceId } = await setup();
    const added = await add("/accounts", { workspaceId, name: "GitHub", secret: "jbsw y3dp-ehpk 3pxp" });
    const { id, createdAt, ...rest } = added;
    assert.ok(id && createdAt);
    assert.deepEqual(rest, {
        workspaceId,
        name: "GitHub",
        username: "",
        secret: "JBSWY3DPEHPK3PXP",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        pinned: false,
    });
    assert.deepEqual((await getAll()).accounts, [added]);
});

test("accounts can be renamed, pinned, moved and deleted", async () => {
    const { call, add, getAll, workspaceId } = await setup();
    const { id } = await add("/accounts", { ...gitHub, workspaceId });
    const target = await add("/workspaces", work);
    const { data } = await call("PATCH", `/accounts/${id}`, { name: "Git", pinned: true, workspaceId: target.id });
    assert.deepEqual([data.name, data.pinned, data.workspaceId], ["Git", true, target.id]);
    assert.deepEqual([data.username, data.secret], [gitHub.username, gitHub.secret]);
    assert.equal((await call("DELETE", `/accounts/${id}`)).status, 200);
    assert.deepEqual((await getAll()).accounts, []);
    assert.equal(stored(id), undefined);
});

test("an account's secret and code settings cannot be changed", async () => {
    const { call, add, workspaceId } = await setup();
    const { id } = await add("/accounts", { ...gitHub, workspaceId });
    for (const change of [{ secret: "AAAAAAAA" }, { digits: 8 }, { id: randomUUID() }, {}]) {
        assert.equal((await call("PATCH", `/accounts/${id}`, change)).status, 422);
    }
});

test("sending the same new record twice adds it once", async () => {
    const { call, add, getAll, workspaceId } = await setup();
    const workspace = { id: randomUUID(), ...work };
    const account = { id: randomUUID(), ...gitHub, workspaceId };
    const first = [await add("/workspaces", workspace), await add("/accounts", account)];
    assert.deepEqual([await add("/workspaces", workspace), await add("/accounts", account)], first);
    assert.equal((await getAll()).accounts.length, 1);
    assert.equal((await call("DELETE", `/accounts/${account.id}`)).status, 200);
    assert.equal((await call("DELETE", `/accounts/${account.id}`)).status, 404);
});

test("deleting a workspace deletes only its own accounts", async () => {
    const { call, add, getAll, workspaceId } = await setup();
    const { id } = await add("/workspaces", work);
    const kept = await add("/accounts", { ...gitHub, workspaceId });
    await add("/accounts", { ...gitHub, workspaceId: id });
    await call("DELETE", `/workspaces/${id}`);
    assert.deepEqual((await getAll()).accounts, [kept]);
});

test("the last workspace cannot be deleted", async () => {
    const { call, getAll, workspaceId } = await setup();
    assert.equal((await call("DELETE", `/workspaces/${workspaceId}`)).status, 409);
    assert.equal((await getAll()).workspaces.length, 1);
});

test("an account needs a workspace that exists", async () => {
    const { call, add, workspaceId } = await setup();
    const missing = await call("POST", "/accounts", { ...gitHub, workspaceId: randomUUID() });
    assert.equal(missing.status, 422);
    assert.ok(missing.errors.workspaceId);
    const { id } = await add("/accounts", { ...gitHub, workspaceId });
    assert.equal((await call("PATCH", `/accounts/${id}`, { workspaceId: randomUUID() })).status, 422);
});

test("secrets are encrypted in the database and bound to their row", async () => {
    const { call, add, workspaceId } = await setup();
    const a = await add("/accounts", { ...gitHub, workspaceId });
    const b = await add("/accounts", { ...gitHub, workspaceId });
    assert.match(stored(a.id)!.secretEnc, /^v1:/);
    assert.equal(stored(a.id)!.secretEnc.includes(gitHub.secret), false);
    assert.notEqual(stored(a.id)!.secretEnc, stored(b.id)!.secretEnc);

    db.update(authAccounts).set({ secretEnc: stored(b.id)!.secretEnc }).where(eq(authAccounts.id, a.id)).run();
    assert.equal((await call("GET")).status, 500);
});

test("another user's records look like they do not exist", async () => {
    const [owner, other] = [await setup(), await setup()];
    const account = await owner.add("/accounts", { ...gitHub, workspaceId: owner.workspaceId });
    const before = await owner.getAll();

    const attempts: [string, string, object?][] = [
        ["PATCH", `/accounts/${account.id}`, { name: "Taken" }],
        ["DELETE", `/accounts/${account.id}`],
        ["POST", "/accounts", { ...gitHub, id: account.id, workspaceId: other.workspaceId }],
        ["PATCH", `/workspaces/${owner.workspaceId}`, { name: "Taken" }],
        ["DELETE", `/workspaces/${owner.workspaceId}`],
        ["POST", "/workspaces", { ...work, id: owner.workspaceId }],
    ];
    for (const [method, path, body] of attempts) {
        assert.equal((await other.call(method, path, body)).status, 404, `${method} ${path}`);
    }
    const intoOwner = await other.call("POST", "/accounts", { ...gitHub, workspaceId: owner.workspaceId });
    assert.equal(intoOwner.status, 422);
    assert.deepEqual(await owner.getAll(), before);
    assert.deepEqual((await other.getAll()).accounts, []);
});

test("invalid fields are named in the reply", async () => {
    const { call, workspaceId } = await setup();
    const account = await call("POST", "/accounts", { workspaceId, name: " ", secret: "not base32!", digits: 7 });
    assert.equal(account.status, 422);
    assert.deepEqual(Object.keys(account.errors).sort(), ["digits", "name", "secret"]);
    assert.deepEqual(Object.keys((await call("POST", "/workspaces", { name: "x", color: "red" })).errors), ["color"]);
});
