import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";
import { startApi } from "./helpers.ts";

const { request, newUser } = await startApi();
const { runServerChecks } = await import("../src/services/serverMonitor.service.ts");

// Local mock VirtFusion End-User API server matching /api/connect and /api/server/*.
let panelState: "running" | "stopped" | "down" = "running";
let lastPowerAction = "";
let lastRenamedTo = "";
let seenAuth = "";

function makeServerPayload(id: string, name: string, ip: string, includeState: boolean) {
    return {
        id,
        name,
        hostname: `${name.toLowerCase().replace(/\s+/g, "-")}.example.com`,
        suspended: false,
        protected: false,
        migrating: false,
        deleting: false,
        backupCreating: false,
        rescue: false,
        vncEnabled: false,
        isoMounted: false,
        uefi: false,
        bootOrder: ["hd", "cdrom"],
        memory: "4096 MB",
        cpu: "2 Core",
        storage: [{ capacity: "50 GB", enabled: true, primary: true }],
        network: {
            primary: {
                mac: "00:FA:D9:01:AC:45",
                limit: "20000 GB",
                ipv4: [{ address: ip, gateway: "203.0.113.1", netmask: "255.255.255.0" }],
                ipv6: [{ subnet: "2604:f440:4:5:4::/80", gateway: "2604:f440:4:5::1", addresses: ["2604:f440:4:5:4::a"] }],
            },
            secondary: [],
        },
        ...(includeState
            ? {
                  state: {
                      status: panelState,
                      running: panelState === "running",
                      cpu: "18.2 %",
                      network: {
                          primary: {
                              traffic: {
                                  rx: 85047516,
                                  tx: 69343413,
                                  total: 154390929,
                              },
                          },
                      },
                  },
              }
            : {}),
    };
}

const mockPanel = createHttpServer((req, res) => {
    seenAuth = req.headers.authorization ?? "";
    if (panelState === "down") {
        res.statusCode = 503;
        res.end(JSON.stringify({ message: "Unavailable" }));
        return;
    }

    if (req.method === "GET" && req.url === "/api/connect") {
        res.statusCode = 200;
        res.end();
        return;
    }

    if (req.method === "GET" && req.url?.startsWith("/api/server?")) {
        res.setHeader("Content-Type", "application/json");
        res.end(
            JSON.stringify({
                current_page: 1,
                data: [
                    makeServerPayload("6b32bae9-83e9-44f9-afd4-244f1fa27a49", "Edge Node", "203.0.113.10", false),
                    makeServerPayload("c23c0144-dd3a-4193-aaeb-bea5ad5e4ac0", "Backup Node", "203.0.113.11", false),
                ],
                next_page_url: null,
            })
        );
        return;
    }

    if (req.method === "GET" && req.url === "/api/server/6b32bae9-83e9-44f9-afd4-244f1fa27a49?state=true") {
        res.setHeader("Content-Type", "application/json");
        res.end(
            JSON.stringify({
                data: makeServerPayload("6b32bae9-83e9-44f9-afd4-244f1fa27a49", "Edge Node", "203.0.113.10", true),
            })
        );
        return;
    }

    if (req.method === "GET" && req.url === "/api/server/c23c0144-dd3a-4193-aaeb-bea5ad5e4ac0?state=true") {
        res.setHeader("Content-Type", "application/json");
        res.end(
            JSON.stringify({
                data: makeServerPayload("c23c0144-dd3a-4193-aaeb-bea5ad5e4ac0", "Backup Node", "203.0.113.11", true),
            })
        );
        return;
    }

    if (req.method === "PUT" && req.url === "/api/server/6b32bae9-83e9-44f9-afd4-244f1fa27a49/name") {
        let body = "";
        req.on("data", (chunk) => {
            body += chunk;
        });
        req.on("end", () => {
            lastRenamedTo = (JSON.parse(body) as { name?: string }).name ?? "";
            res.statusCode = 204;
            res.end();
        });
        return;
    }

    if (req.method === "POST" && req.url?.startsWith("/api/server/6b32bae9-83e9-44f9-afd4-244f1fa27a49/")) {
        lastPowerAction = req.url.split("/").pop() ?? "";
        if (lastPowerAction === "shutdown" || lastPowerAction === "powerOff") panelState = "stopped";
        if (lastPowerAction === "boot" || lastPowerAction === "restart") panelState = "running";
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ data: { task: { id: 2892, status: "accepted" } } }));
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
    const serverUuid = "6b32bae9-83e9-44f9-afd4-244f1fa27a49";

    const created = await request(
        "POST",
        "/servers",
        { panelUrl, serverId: serverUuid, apiToken: "vf_secret_token_9876", label: "My Edge" },
        accessToken
    );
    assert.equal(created.status, 201);
    assert.equal(created.data.label, "My Edge");
    assert.equal(created.data.hostname, "edge-node.example.com");
    assert.equal(created.data.primaryIp, "203.0.113.10");
    assert.equal(created.data.lastStatus, "online");
    assert.equal("tokenHint" in created.data, false);
    assert.equal("tokenEnc" in created.data, false);
    assert.equal(seenAuth, "Bearer vf_secret_token_9876");

    // Rename propagates to VirtFusion PUT /api/server/:id/name
    const renamed = await request("PATCH", `/servers/${created.data.id}`, { label: "Renamed Edge" }, accessToken);
    assert.equal(renamed.status, 200);
    assert.equal(lastRenamedTo, "Renamed Edge");

    // Power action: poweroff -> VirtFusion /powerOff -> offline + downtime event
    const off = await request("POST", `/servers/${created.data.id}/power`, { action: "poweroff" }, accessToken);
    assert.equal(off.status, 200);
    assert.equal(lastPowerAction, "powerOff");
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

test("discovers servers from panel token, imports them, and records metric logs", async () => {
    panelState = "running";
    const { accessToken } = await newUser();

    const discovered = await request(
        "POST",
        "/servers/discover",
        { panelUrl, apiToken: "vf_panel_token_1234" },
        accessToken
    );
    assert.equal(discovered.status, 200);
    assert.equal(discovered.data.servers.length, 2);
    assert.equal(discovered.data.servers[0].alreadyImported, false);

    const imported = await request(
        "POST",
        "/servers/import",
        {
            panelUrl,
            apiToken: "vf_panel_token_1234",
            servers: [
                { serverId: "6b32bae9-83e9-44f9-afd4-244f1fa27a49", label: "Primary Edge" },
                { serverId: "c23c0144-dd3a-4193-aaeb-bea5ad5e4ac0" },
            ],
        },
        accessToken
    );
    assert.equal(imported.status, 201);
    assert.equal(imported.data.imported.length, 2);
    assert.equal(imported.data.skipped, 0);

    // Re-discover shows alreadyImported = true
    const discoveredAgain = await request(
        "POST",
        "/servers/discover",
        { panelUrl, apiToken: "vf_panel_token_1234" },
        accessToken
    );
    assert.equal(discoveredAgain.data.servers[0].alreadyImported, true);
    assert.equal(discoveredAgain.data.servers[1].alreadyImported, true);

    // Detail includes full server info, parsed specs, traffic, logs, and summary
    const edgeId = imported.data.imported[0].id;
    const backupId = imported.data.imported[1].id;
    const reordered = await request(
        "POST",
        "/servers/reorder",
        {
            items: [
                { id: backupId, sortOrder: 0, groupName: "Backup" },
                { id: edgeId, sortOrder: 1, groupName: "Production" },
            ],
        },
        accessToken
    );
    assert.equal(reordered.status, 200);
    assert.equal(reordered.data.servers[0].id, backupId);
    assert.equal(reordered.data.servers[0].groupName, "Backup");
    assert.equal(reordered.data.servers[1].groupName, "Production");

    const detail = await request("GET", `/servers/${edgeId}?range=30d`, undefined, accessToken);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.server.details.cpuCores, 2);
    assert.equal(detail.data.server.details.memoryMb, 4096);
    assert.equal(detail.data.server.details.diskGb, 50);
    assert.equal(detail.data.server.details.bandwidthGb, 20000);
    assert.equal(detail.data.server.details.mac, "00:FA:D9:01:AC:45");
    assert.ok(detail.data.logs.length >= 1);
    assert.equal(detail.data.summary.avgCpuPct, 18.2);
    assert.equal(detail.data.summary.uptimePct, 100);
});
