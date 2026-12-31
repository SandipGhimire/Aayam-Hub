import type { PowerAction } from "../schemas/server.schema.ts";
import { HttpError } from "../utils/httpError.ts";

export interface ServerDetails {
    uuid?: string;
    cpuCores?: number | null;
    memoryMb?: number | null;
    diskGb?: number | null;
    bandwidthGb?: number | null;
    osName?: string;
    nodeName?: string;
    location?: string;
    hypervisor?: string;
    planName?: string;
    mac?: string;
    gateway?: string;
    netmask?: string;
    uefi?: boolean;
    rescue?: boolean;
    vncEnabled?: boolean;
    isoMounted?: boolean;
    protected?: boolean;
    migrating?: boolean;
    deleting?: boolean;
    backupCreating?: boolean;
    bootOrder?: string[];
    monthlyPeriodStart?: string;
    monthlyPeriodEnd?: string;
    serverCreatedAt?: string;
    trafficRxBytes?: number | null;
    trafficTxBytes?: number | null;
    ipv4List?: string[];
    ipv6List?: string[];
}

export interface ServerMetrics {
    latencyMs: number | null;
    cpuPct: number | null;
    memoryUsedMb: number | null;
    diskUsedGb: number | null;
    bandwidthUsedGb: number | null;
}

export interface VirtfusionSnapshot {
    serverId: string;
    name: string;
    hostname: string;
    primaryIp: string;
    suspended: boolean;
    powerState: string;
    status: "online" | "offline" | "unknown";
    isOnline: boolean;
    details: ServerDetails;
    metrics: ServerMetrics;
}

const ONLINE_STATES = new Set(["running", "online", "started", "active"]);
const OFFLINE_STATES = new Set([
    "stopped",
    "shutoff",
    "shut_off",
    "off",
    "poweroff",
    "crashed",
    "failed",
    "build_failed",
]);

const POWER_PATH: Record<PowerAction, string> = {
    boot: "boot",
    restart: "restart",
    shutdown: "shutdown",
    poweroff: "powerOff",
};

function asRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

/** Parses numeric values from numbers or unit strings like "1024 MB", "2 Core", "0.3 %", "20000 GB". */
function parseUnitNumber(value: unknown): number | null {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
        const match = value.trim().match(/^-?\d+(?:\.\d+)?/);
        if (match) {
            const parsed = Number(match[0]);
            if (Number.isFinite(parsed)) return parsed;
        }
    }
    return null;
}

function parseMemoryMb(value: unknown): number | null {
    const num = parseUnitNumber(value);
    if (num === null) return null;
    if (typeof value === "string" && /\bgb\b/i.test(value)) return Math.round(num * 1024);
    return num;
}

function extractPowerState(data: Record<string, unknown>): { powerState: string; isRunningFlag: boolean | null } {
    const stateObj = asRecord(data.state);
    if (stateObj) {
        const running = typeof stateObj.running === "boolean" ? stateObj.running : null;
        const status = asString(stateObj.status).toLowerCase();
        if (status) return { powerState: status, isRunningFlag: running };
        if (running !== null) return { powerState: running ? "running" : "stopped", isRunningFlag: running };
    }

    const remote = data.remoteState;
    if (typeof remote === "string" && remote.trim()) {
        return { powerState: remote.trim().toLowerCase(), isRunningFlag: null };
    }
    const remoteRec = asRecord(remote);
    if (remoteRec) {
        const state = remoteRec.state ?? remoteRec.powerState ?? remoteRec.status;
        if (typeof state === "string" && state.trim()) {
            return { powerState: state.trim().toLowerCase(), isRunningFlag: null };
        }
    }
    if (typeof data.powerState === "string" && data.powerState.trim()) {
        return { powerState: data.powerState.trim().toLowerCase(), isRunningFlag: null };
    }
    if (typeof data.state === "string" && data.state.trim()) {
        return { powerState: data.state.trim().toLowerCase(), isRunningFlag: null };
    }
    return { powerState: "unknown", isRunningFlag: null };
}

function resolveStatus(
    suspended: boolean,
    deleting: boolean,
    powerState: string,
    isRunningFlag: boolean | null
): "online" | "offline" | "unknown" {
    if (suspended || deleting) return "offline";
    if (isRunningFlag === true || ONLINE_STATES.has(powerState)) return "online";
    if (isRunningFlag === false || OFFLINE_STATES.has(powerState)) return "offline";
    return "unknown";
}

function extractIpLists(data: Record<string, unknown>): {
    primaryIp: string;
    gateway?: string;
    netmask?: string;
    ipv4List: string[];
    ipv6List: string[];
    mac?: string;
    bandwidthGb: number | null;
} {
    const net = asRecord(data.network);
    const primaryNet = asRecord(net?.primary);
    const secondaryNet = asRecord(net?.secondary);

    const ipv4List: string[] = [];
    const ipv6List: string[] = [];
    let gateway: string | undefined;
    let netmask: string | undefined;

    const collectFromNet = (iface: Record<string, unknown> | null, isPrimary: boolean): void => {
        if (!iface) return;
        const v4 = Array.isArray(iface.ipv4) ? iface.ipv4 : [];
        for (const item of v4) {
            const rec = asRecord(item);
            const ip = asString(rec?.address) || asString(rec?.ip);
            if (ip && !ipv4List.includes(ip)) ipv4List.push(ip);
            if (isPrimary && !gateway) gateway = asString(rec?.gateway) || undefined;
            if (isPrimary && !netmask) netmask = asString(rec?.netmask) || undefined;
        }
        const v6 = Array.isArray(iface.ipv6) ? iface.ipv6 : [];
        for (const item of v6) {
            const rec = asRecord(item);
            if (!rec) continue;
            if (Array.isArray(rec.addresses)) {
                for (const addr of rec.addresses) {
                    const s = asString(addr);
                    if (s && !ipv6List.includes(s)) ipv6List.push(s);
                }
            } else {
                const s = asString(rec.address) || asString(rec.ip) || asString(rec.subnet);
                if (s && !ipv6List.includes(s)) ipv6List.push(s);
            }
        }
    };

    collectFromNet(primaryNet, true);
    collectFromNet(secondaryNet, false);

    if (ipv4List.length === 0 && Array.isArray(data.ipv4)) {
        for (const item of data.ipv4) {
            const rec = asRecord(item);
            const ip = asString(rec?.address) || asString(rec?.ip);
            if (ip && !ipv4List.includes(ip)) ipv4List.push(ip);
        }
    }

    const primaryIp = ipv4List[0] ?? "";
    const mac = asString(primaryNet?.mac) || undefined;
    const bandwidthGb = parseUnitNumber(primaryNet?.limit);

    return { primaryIp, gateway, netmask, ipv4List, ipv6List, mac, bandwidthGb };
}

function extractStorageGb(data: Record<string, unknown>): number | null {
    if (Array.isArray(data.storage)) {
        let total = 0;
        let found = false;
        for (const item of data.storage) {
            const rec = asRecord(item);
            if (!rec || rec.enabled === false) continue;
            const cap = parseUnitNumber(rec.capacity);
            if (cap !== null) {
                total += cap;
                found = true;
            }
        }
        if (found) return total;
    }
    return parseUnitNumber(data.storage) ?? parseUnitNumber(data.disk);
}

function extractDetails(
    data: Record<string, unknown>,
    netInfo: ReturnType<typeof extractIpLists>
): ServerDetails {
    const stateObj = asRecord(data.state);
    const stateNet = asRecord(stateObj?.network);
    const statePrimary = asRecord(stateNet?.primary);
    const traffic = asRecord(statePrimary?.traffic);
    const period = asRecord(data.currentMonthlyPeriod);

    const bootOrder = Array.isArray(data.bootOrder)
        ? data.bootOrder.map((v) => asString(v)).filter(Boolean)
        : undefined;

    return {
        uuid: asString(data.id) || asString(data.uuid) || undefined,
        cpuCores: parseUnitNumber(data.cpu),
        memoryMb: parseMemoryMb(data.memory),
        diskGb: extractStorageGb(data),
        bandwidthGb: netInfo.bandwidthGb,
        osName: asString(asRecord(data.os)?.name) || asString(data.osName) || undefined,
        nodeName: asString(asRecord(data.hypervisor)?.name) || asString(data.nodeName) || undefined,
        location: asString(data.location) || undefined,
        hypervisor: asString(asRecord(data.hypervisor)?.type) || undefined,
        planName: asString(asRecord(data.package)?.name) || undefined,
        mac: netInfo.mac,
        gateway: netInfo.gateway,
        netmask: netInfo.netmask,
        uefi: typeof data.uefi === "boolean" ? data.uefi : undefined,
        rescue: typeof data.rescue === "boolean" ? data.rescue : undefined,
        vncEnabled: typeof data.vncEnabled === "boolean" ? data.vncEnabled : undefined,
        isoMounted: typeof data.isoMounted === "boolean" ? data.isoMounted : undefined,
        protected: typeof data.protected === "boolean" ? data.protected : undefined,
        migrating: typeof data.migrating === "boolean" ? data.migrating : undefined,
        deleting: typeof data.deleting === "boolean" ? data.deleting : undefined,
        backupCreating: typeof data.backupCreating === "boolean" ? data.backupCreating : undefined,
        bootOrder,
        monthlyPeriodStart: asString(period?.start) || undefined,
        monthlyPeriodEnd: asString(period?.end) || undefined,
        serverCreatedAt: asString(data.created) || undefined,
        trafficRxBytes: parseUnitNumber(traffic?.rx),
        trafficTxBytes: parseUnitNumber(traffic?.tx),
        ipv4List: netInfo.ipv4List,
        ipv6List: netInfo.ipv6List,
    };
}

function extractMetrics(data: Record<string, unknown>, latencyMs: number | null): ServerMetrics {
    const stateObj = asRecord(data.state);
    const stateNet = asRecord(stateObj?.network);
    const statePrimary = asRecord(stateNet?.primary);
    const traffic = asRecord(statePrimary?.traffic);

    const cpuPct = parseUnitNumber(stateObj?.cpu);
    const totalTrafficBytes = parseUnitNumber(traffic?.total);
    const bandwidthUsedGb =
        totalTrafficBytes !== null ? Math.round((totalTrafficBytes / 1024 ** 3) * 1000) / 1000 : null;

    return {
        latencyMs,
        cpuPct,
        memoryUsedMb: null,
        diskUsedGb: null,
        bandwidthUsedGb,
    };
}

function parseVirtfusionServerData(data: Record<string, unknown>, latencyMs: number | null): VirtfusionSnapshot {
    const hostname = asString(data.hostname);
    const name = asString(data.name) || hostname || asString(data.id);
    const suspended = Boolean(data.suspended);
    const deleting = Boolean(data.deleting);
    const { powerState, isRunningFlag } = extractPowerState(data);
    const status = resolveStatus(suspended, deleting, powerState, isRunningFlag);
    const netInfo = extractIpLists(data);

    return {
        serverId: String(data.id ?? ""),
        name,
        hostname,
        primaryIp: netInfo.primaryIp,
        suspended,
        powerState,
        status,
        isOnline: status === "online",
        details: extractDetails(data, netInfo),
        metrics: extractMetrics(data, latencyMs),
    };
}

function authHeaders(apiToken: string): Record<string, string> {
    return {
        Authorization: `Bearer ${apiToken}`,
        Accept: "application/json",
    };
}

async function readErrorMessage(response: Response): Promise<string> {
    try {
        const body = (await response.json()) as { message?: string; error?: string };
        if (typeof body?.message === "string" && body.message.trim()) return body.message.trim();
        if (typeof body?.error === "string" && body.error.trim()) return body.error.trim();
    } catch {
        // ignore JSON parse errors
    }
    return `VirtFusion returned HTTP ${response.status}`;
}

export async function verifyVirtfusionToken(panelUrl: string, apiToken: string): Promise<void> {
    const response = await fetch(`${panelUrl}/api/connect`, {
        method: "GET",
        headers: authHeaders(apiToken),
        signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 401 || response.status === 403) {
        throw new HttpError(400, await readErrorMessage(response));
    }
    if (!response.ok && response.status !== 404) {
        throw new HttpError(502, await readErrorMessage(response));
    }
}

export async function fetchVirtfusionServer(
    panelUrl: string,
    serverId: string,
    apiToken: string
): Promise<VirtfusionSnapshot> {
    const url = `${panelUrl}/api/server/${encodeURIComponent(serverId)}?state=true`;
    const startedAt = Date.now();
    const response = await fetch(url, {
        method: "GET",
        headers: authHeaders(apiToken),
        signal: AbortSignal.timeout(10_000),
    });
    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
        throw new Error(await readErrorMessage(response));
    }

    const payload = (await response.json()) as { data?: Record<string, unknown> };
    const data = asRecord(payload?.data);
    if (!data) {
        throw new Error("VirtFusion returned an unexpected response.");
    }

    return parseVirtfusionServerData(data, latencyMs);
}

export async function fetchVirtfusionServers(panelUrl: string, apiToken: string): Promise<VirtfusionSnapshot[]> {
    await verifyVirtfusionToken(panelUrl, apiToken);

    const results: VirtfusionSnapshot[] = [];
    let nextUrl: string | null = `${panelUrl}/api/server?results=20`;

    for (let page = 0; page < 10 && nextUrl; page += 1) {
        const startedAt = Date.now();
        const response = await fetch(nextUrl, {
            method: "GET",
            headers: authHeaders(apiToken),
            signal: AbortSignal.timeout(15_000),
        });
        const latencyMs = Date.now() - startedAt;

        if (!response.ok) {
            throw new HttpError(
                response.status === 401 || response.status === 403 ? 400 : 502,
                await readErrorMessage(response)
            );
        }

        const payload = (await response.json()) as {
            data?: unknown;
            next_page_url?: string | null;
        };

        if (!Array.isArray(payload?.data)) {
            throw new HttpError(502, "VirtFusion returned an unexpected server list.");
        }

        for (const item of payload.data) {
            const rec = asRecord(item);
            if (!rec || rec.id === undefined || rec.id === null) continue;
            results.push(parseVirtfusionServerData(rec, latencyMs));
        }

        const next = payload.next_page_url;
        if (typeof next === "string" && next.trim()) {
            nextUrl = next.startsWith("http") ? next : `${panelUrl}${next.startsWith("/") ? "" : "/"}${next}`;
        } else {
            nextUrl = null;
        }
    }

    return results;
}

export async function renameVirtfusionServer(
    panelUrl: string,
    serverId: string,
    apiToken: string,
    name: string
): Promise<void> {
    const url = `${panelUrl}/api/server/${encodeURIComponent(serverId)}/name`;
    const response = await fetch(url, {
        method: "PUT",
        headers: {
            ...authHeaders(apiToken),
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
        signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
        throw new HttpError(502, await readErrorMessage(response));
    }
}

export async function sendVirtfusionPower(
    panelUrl: string,
    serverId: string,
    apiToken: string,
    action: PowerAction
): Promise<void> {
    const segment = POWER_PATH[action];
    const url = `${panelUrl}/api/server/${encodeURIComponent(serverId)}/${segment}`;
    const response = await fetch(url, {
        method: "POST",
        headers: authHeaders(apiToken),
        signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
        throw new HttpError(502, await readErrorMessage(response));
    }
}
