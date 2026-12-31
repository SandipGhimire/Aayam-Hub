import assert from "node:assert/strict";
import { test } from "node:test";
import { startApi } from "./helpers.ts";

const { request } = await startApi();
const { env } = await import("../src/config/env.ts");
const { isTurnstileEnabled, verifyTurnstileToken } = await import("../src/services/turnstile.service.ts");

test("GET /auth/config reports turnstile status", async () => {
    const reply = await request("GET", "/auth/config");
    assert.equal(reply.status, 200);
    assert.equal(typeof reply.data.turnstileEnabled, "boolean");
});

test("verifyTurnstileToken enforces token when TURNSTILE_SECRET_KEY is configured", async () => {
    const originalKey = env.TURNSTILE_SECRET_KEY;
    const originalFetch = globalThis.fetch;

    try {
        env.TURNSTILE_SECRET_KEY = "test_turnstile_secret";
        assert.equal(isTurnstileEnabled(), true);

        await assert.rejects(() => verifyTurnstileToken(undefined), {
            status: 400,
        });

        globalThis.fetch = (async () =>
            new Response(JSON.stringify({ success: false }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            })) as typeof fetch;

        await assert.rejects(() => verifyTurnstileToken("bad-token", "203.0.113.5"), {
            status: 403,
        });

        globalThis.fetch = (async () =>
            new Response(JSON.stringify({ success: true }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            })) as typeof fetch;

        await verifyTurnstileToken("good-token", "203.0.113.5");
    } finally {
        env.TURNSTILE_SECRET_KEY = originalKey;
        globalThis.fetch = originalFetch;
    }
});
