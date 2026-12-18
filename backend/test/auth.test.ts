import assert from "node:assert/strict";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { refreshTokens } from "../src/db/schema.ts";
import { newUserSchema } from "../src/schemas/auth.schema.ts";
import { startApi } from "./helpers.ts";

const { baseUrl, db, request, post, newUser } = await startApi();
// Imported after startApi, which sets the environment this module reads.
const { createUser } = await import("../src/services/auth.service.ts");
const refresh = (refreshToken: string) => post("/auth/refresh", { refreshToken });

test("sign in and read the profile", async () => {
    const user = await newUser();
    const login = await post("/auth/login", { username: ` ${user.username.toUpperCase()} `, password: user.password });
    assert.equal(login.status, 200);
    assert.equal("passwordHash" in login.data.user, false);

    const me = await fetch(`${baseUrl}/auth/me`, { headers: { Authorization: `Bearer ${login.data.accessToken}` } });
    assert.equal(((await me.json()) as any).data.username, user.username);
    assert.equal(me.headers.get("cache-control"), "no-store");
});

test("a username can have one user", async () => {
    const { username, password } = await newUser();
    await assert.rejects(createUser({ username, password }), { status: 409 });
});

test("new users need a username and a password bcrypt can use in full", () => {
    const accepts = (username: string, password: string) => newUserSchema.safeParse({ username, password }).success;
    assert.equal(accepts("admin", "admin@123"), true);
    assert.equal(accepts("  ", "correct horse battery"), false);
    assert.equal(accepts("admin", "short"), false);
    assert.equal(accepts("admin", "é".repeat(40)), false);
});

test("wrong username and wrong password look the same", async () => {
    const { username } = await newUser();
    const wrongPassword = await post("/auth/login", { username, password: "nope" });
    const wrongUsername = await post("/auth/login", { username: "nobody", password: "nope" });
    assert.equal(wrongPassword.status, 401);
    assert.deepEqual(wrongPassword, wrongUsername);
});

test("invalid input is reported per field", async () => {
    const reply = await post("/auth/login", { username: "", password: "" });
    assert.equal(reply.status, 422);
    assert.deepEqual(Object.keys(reply.errors).sort(), ["password", "username"]);
    assert.equal((await post("/auth/login", "{broken")).status, 400);
});

test("a missing, forged or unsigned access token is refused", async () => {
    const none = Buffer.from('{"alg":"none"}').toString("base64url");
    const claims = Buffer.from('{"sub":"x"}').toString("base64url");
    for (const token of [undefined, "forged", `${none}.${claims}.`]) {
        assert.equal((await request("GET", "/authenticator", undefined, token)).status, 401);
    }
});

test("refresh replaces the token", async () => {
    const user = await newUser();
    const first = await refresh(user.refreshToken);
    assert.equal(first.status, 200);
    assert.notEqual(first.data.refreshToken, user.refreshToken);
    assert.equal((await refresh(first.data.refreshToken)).status, 200);
});

test("a refresh can be repeated when the reply was lost", async () => {
    const user = await newUser();
    await refresh(user.refreshToken);
    const retry = await refresh(user.refreshToken);
    assert.equal(retry.status, 200);
    assert.equal((await refresh(retry.data.refreshToken)).status, 200);
});

test("reusing an old token ends the whole login", async () => {
    const user = await newUser();
    const second = await refresh(user.refreshToken);
    const third = await refresh(second.data.refreshToken);
    assert.equal((await refresh(user.refreshToken)).status, 401);
    assert.equal((await refresh(third.data.refreshToken)).status, 401);
});

test("an expired refresh token is refused", async () => {
    const user = await newUser();
    db.update(refreshTokens).set({ expiresAt: 1 }).where(eq(refreshTokens.userId, user.id)).run();
    assert.equal((await refresh(user.refreshToken)).status, 401);
});

test("signing out ends only this login", async () => {
    const user = await newUser();
    const other = await post("/auth/login", { username: user.username, password: user.password });
    assert.equal((await post("/auth/logout", { refreshToken: user.refreshToken })).status, 200);
    assert.equal((await refresh(user.refreshToken)).status, 401);
    assert.equal((await refresh(other.data.refreshToken)).status, 200);
});
