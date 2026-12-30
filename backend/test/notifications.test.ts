import assert from "node:assert/strict";
import { test } from "node:test";
import { startApi } from "./helpers.ts";

const { request, newUser } = await startApi();

test("notifications require sign-in", async () => {
    const reply = await request("POST", "/notifications/token", {
        provider: "fcm",
        target: "fcm_token_example_123456",
    });
    assert.equal(reply.status, 401);
});

test("registers and removes a device push token", async () => {
    const { accessToken } = await newUser();

    const save = await request(
        "POST",
        "/notifications/token",
        { provider: "fcm", target: "fcm_token_example_123456" },
        accessToken
    );
    assert.equal(save.status, 200);

    const status = await request("GET", "/notifications/status", undefined, accessToken);
    assert.equal(status.status, 200);
    assert.equal(status.data.tokenCount, 1);
    assert.equal(status.data.tokens[0].hint, "123456");

    const remove = await request(
        "DELETE",
        "/notifications/token",
        { target: "fcm_token_example_123456" },
        accessToken
    );
    assert.equal(remove.status, 200);
});
