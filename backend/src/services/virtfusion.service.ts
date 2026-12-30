import type { PowerAction } from "../schemas/server.schema.ts";
import { HttpError } from "../utils/httpError.ts";

export interface VirtfusionSnapshot {
    name: string;
    hostname: string;
    primaryIp: string;
    suspended: boolean;
    powerState: string;
    isOnline: boolean;
}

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

function extractPowerState(data: Record<string, unknown>): string {
    const remote = data.remoteState;
    if (typeof remote === "string" && remote.trim()) return remote.trim().toLowerCase();
    if (remote && typeof remote === "object") {
        const state = (remote as Record<string, unknown>).state ?? (remote as Record<string, unknown>).powerState;
        if (typeof state === "string" && state.trim()) return state.trim().toLowerCase();
    }
    if (typeof data.powerState === "string" && data.powerState.trim()) return data.powerState.trim().toLowerCase();
    if (typeof data.state === "string" && data.state.trim()) return data.state.trim().toLowerCase();
    return "unknown";
}

function extractPrimaryIp(data: Record<string, unknown>): string {
    const list = Array.isArray(data.ipv4)
        ? data.ipv4
        : Array.isArray((data.network as Record<string, unknown> | undefined)?.interfaces)
          ? (((data.network as Record<string, unknown>).interfaces as Array<Record<string, unknown>>)[0]?.ipv4 as unknown[]) ??
            []
          : [];
    const items = list.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
    const primary = items.find((item) => item.primary === true) ?? items[0];
    return typeof primary?.ip === "string" ? primary.ip : typeof primary?.address === "string" ? primary.address : "";
}

function authHeaders(apiToken: string): Record<string, string> {
    return {
        Authorization: `Bearer ${apiToken}`,
        Accept: "application/json",
    };
}

export async function fetchVirtfusionServer(
    panelUrl: string,
    serverId: string,
    apiToken: string
): Promise<VirtfusionSnapshot> {
    const url = `${panelUrl}/api/v1/server/${encodeURIComponent(serverId)}?remoteState=true`;
    const response = await fetch(url, {
        method: "GET",
        headers: authHeaders(apiToken),
        signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
        throw new Error(`VirtFusion returned HTTP ${response.status}`);
    }

    const payload = (await response.json()) as { data?: Record<string, unknown> };
    const data = payload?.data;
    if (!data || typeof data !== "object") {
        throw new Error("VirtFusion returned an unexpected response.");
    }

    const hostname = typeof data.hostname === "string" ? data.hostname : "";
    const name = typeof data.name === "string" && data.name.trim() ? data.name.trim() : hostname;
    const suspended = Boolean(data.suspended);
    const buildFailed = Boolean(data.buildFailed);
    const powerState = extractPowerState(data);
    const isOnline = !suspended && !buildFailed && !OFFLINE_STATES.has(powerState);

    return {
        name,
        hostname,
        primaryIp: extractPrimaryIp(data),
        suspended,
        powerState,
        isOnline,
    };
}

export async function sendVirtfusionPower(
    panelUrl: string,
    serverId: string,
    apiToken: string,
    action: PowerAction
): Promise<void> {
    const url = `${panelUrl}/api/v1/servers/${encodeURIComponent(serverId)}/power/${action}`;
    let response: Response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers: authHeaders(apiToken),
            signal: AbortSignal.timeout(15_000),
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Could not reach VirtFusion.";
        throw new HttpError(502, `Could not send ${action} to VirtFusion: ${message}`);
    }

    if (!response.ok) {
        throw new HttpError(response.status === 423 || response.status === 409 ? response.status : 502, `VirtFusion refused ${action} (HTTP ${response.status}).`);
    }
}
