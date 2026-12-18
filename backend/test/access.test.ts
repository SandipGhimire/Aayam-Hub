import assert from "node:assert/strict";
import { test } from "node:test";
import { startApi } from "./helpers.ts";

const { baseUrl, post } = await startApi();

test("there is no public sign-up", async () => {
    const reply = await post("/auth/register", { username: "a@example.com", password: "correct horse battery" });
    assert.equal(reply.status, 404);
});

test("only the app's origins get CORS access", async () => {
    const allowed = async (origin: string) =>
        (await fetch(`${baseUrl}/health`, { headers: { Origin: origin } })).headers.get("access-control-allow-origin");
    assert.equal(await allowed("https://appassets.androidplatform.net"), "https://appassets.androidplatform.net");
    assert.equal(await allowed("app://local"), "app://local");
    assert.equal(await allowed("https://evil.example"), null);
});

test("unknown paths use the error format", async () => {
    const reply = await post("/nope", {});
    assert.deepEqual(reply, { status: 404, message: "Not found.", errors: {} });
});

test("repeated sign-in attempts are slowed down", async () => {
    // Invalid bodies count too, and skip the slow password check.
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await post("/auth/login", {})).status);
    assert.equal(statuses[19], 422);
    assert.equal(statuses[20], 429);
});
