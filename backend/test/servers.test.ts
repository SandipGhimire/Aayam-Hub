import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";
import { startApi } from "./helpers.ts";

const { request, newUser } = await startApi();
const { runServerChecks } = await import("../src/services/serverMonitor.service.ts");

// Local mock VirtFusion API server supporting multiple panels / states.
let panelState: "running" | "stopped" | "down" = "running";
let lastPowerAction = "";
let seenAuth = "";

const mockPanel = createHttpServer((req, res) => {
    seenAuth = req.headers.authorization ?? "";
    if (panelState === "down") {
        res.statusCode = 503;
        res.end(JSON.stringify({ message: "Unavailable" }));
        return;
    }

    if (req.method === "GET" && req.url?.startsWith("/api/v1/servers/42")) {
        res.setHeader("Content-Type", "application/json");
        res.end(
            JSON.stringify({
                data: {
                    id: 42,
                    name: "Edge Node",
                    hostname: "edge01.example.com",
                    state: "complete",
                    remoteState: { state: panelState },
                    suspended: false,
                    ipv4: [{ ip: "203.0.113.10", primary: true }],
                },
            })
        );
        return;
    }

    if (req.method === "POST" && req.url?.startsWith("/api/v1/servers/42/power/")) {
        lastPowerAction = req.url.split("/").pop() ?? "";
        if (lastPowerAction === "shutdown" || lastPowerAction === "poweroff") panelState = "stopped";
        if (lastPowerAction === "boot" || lastPowerAction === "restart") panelState = "running";
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: { queued: true } }));
        return;
    }

    res.statusCode = 404;
    res.end();
});

let panelUrl = "";

before(async () => {
    await new Promise<void>((resolve) => mockPanel.listen(0, "127.0.0.1", resolve));
    const addr = mockPanel.address();
    if (!addr || typeof addr === "string") throw new Error("Mock panel failed to bind");
    panelUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
    await new Promise<void>((resolve) => mockPanel.close(() => resolve()));
});

test("servers require sign-in", async () => {
    const reply = await request("GET", "/servers");
    assert.equal(reply.status, 401);
});

test("adds a VirtFusion VPS, encrypts token, controls power, and records downtime", async () => {
    panelState = "running";
    const { accessToken } = await newUser();

    const created = await request(
        "POST",
        "/servers",
        { panelUrl, serverId: "42", apiToken: "vf_secret_token_9876", label: "My Edge" },
        accessToken
    );
    assert.equal(created.status, 201);
    assert.equal(created.data.label, "My Edge");
    assert.equal(created.data.hostname, "edge01.example.com");
    assert.equal(created.data.primaryIp, "203.0.113.10");
    assert.equal(created.data.lastStatus, "online");
    assert.equal(created.data.tokenHint, "9876");
    assert.equal("tokenEnc" in created.data, false);
    assert.equal(seenAuth, "Bearer vf_secret_token_9876");

    // Power action: shutdown -> offline + downtime event
    const off = await request("POST", `/servers/${created.data.id}/power`, { action: "shutdown" }, accessToken);
    assert.equal(off.status, 200);
    assert.equal(lastPowerAction, "shutdown");
    assert.equal(off.data.lastStatus, "offline");

    // Alert should appear in list
    const list1 = await request("GET", "/servers", undefined, accessToken);
    assert.equal(list1.data.alerts.length, 1);
    assert.equal(list1.data.alerts[0].status, "down");

    // 5-min monitor detects recovery when panel reports running again
    panelState = "running";
    await runServerChecks();

    const detail = await request("GET", `/servers/${created.data.id}`, undefined, accessToken);
    assert.equal(detail.data.server.lastStatus, "online");
    assert.equal(detail.data.events[0].status, "recovered");
    assert.ok(detail.data.events[0].endedAt !== null);

    // Acknowledge alert
    const ack = await request("POST", `/servers/alerts/${list1.data.alerts[0].id}/ack`, undefined, accessToken);
    assert.equal(ack.status, 200);
    const list2 = await request("GET", "/servers", undefined, accessToken);
    assert.equal(list2.data.alerts.length, 0);

    // Another user cannot see or touch it
    const other = await newUser();
    const forbidden = await request("GET", `/servers/${created.data.id}`, undefined, other.accessToken);
    assert.equal(forbidden.status, 404);
});
