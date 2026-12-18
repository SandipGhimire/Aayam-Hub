import assert from "node:assert/strict";
import { test } from "node:test";
import { startApi } from "./helpers.ts";

const { post } = await startApi();
const { createUser, getOnlyUser, setOnlyUser } = await import("../src/services/auth.service.ts");

test("setting the login creates one user, then changes it and signs out devices", async () => {
    assert.equal(getOnlyUser(), undefined);
    const before = { username: "old@example.com", password: "correct horse battery" };
    const after = { username: "new@example.com", password: "another long password" };

    const created = await setOnlyUser(before);
    const { data } = await post("/auth/login", before);

    const changed = await setOnlyUser(after);
    assert.equal(changed.id, created.id);
    assert.deepEqual(getOnlyUser(), changed);
    assert.equal((await post("/auth/login", before)).status, 401);
    assert.equal((await post("/auth/login", after)).status, 200);
    assert.equal((await post("/auth/refresh", { refreshToken: data.refreshToken })).status, 401);
});

test("nothing is guessed when there is more than one user", async () => {
    await createUser({ username: "second@example.com", password: "correct horse battery" });
    await assert.rejects(setOnlyUser({ username: "x@example.com", password: "correct horse battery" }), { status: 409 });
});
