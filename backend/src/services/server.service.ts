import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "../config/db.ts";
import { vpsDowntimeEvents, vpsMetricLogs, vpsServers } from "../db/schema.ts";
import type {
    CreateServerInput,
    DiscoverServersInput,
    ImportServersInput,
    LogRange,
    PowerAction,
    ReorderServersInput,
    UpdateServerInput,
} from "../schemas/server.schema.ts";
import { HttpError } from "../utils/httpError.ts";
import { logger } from "../utils/logger.ts";
import { decryptSecret, encryptSecret } from "./crypto.service.ts";
import { sendPushToUser } from "./push.service.ts";
import {
    fetchVirtfusionServer,
    fetchVirtfusionServers,
    renameVirtfusionServer,
    sendVirtfusionPower,
    type ServerDetails,
    type VirtfusionSnapshot,
} from "./virtfusion.service.ts";

export const LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const RANGE_MS: Record<LogRange, number> = {
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000,
};

type ServerRow = typeof vpsServers.$inferSelect;
type EventRow = typeof vpsDowntimeEvents.$inferSelect;
type MetricLogRow = typeof vpsMetricLogs.$inferSelect;

export interface PublicServer {
    id: string;
    label: string;
    groupName: string;
    sortOrder: number;
    panelUrl: string;
    serverId: string;
    lastStatus: "online" | "offline" | "unknown";
    powerState: string;
    hostname: string;
    primaryIp: string;
    suspended: boolean;
    details: ServerDetails;
    lastError: string;
    lastCheckedAt: number | null;
    lastDownAt: number | null;
    createdAt: number;
    updatedAt: number;
}

export interface DowntimeAlert extends EventRow {
    serverLabel: string;
    panelUrl: string;
}

export interface ServerLogSummary {
    range: LogRange;
    totalChecks: number;
    downChecks: number;
    uptimePct: number | null;
    avgLatencyMs: number | null;
    minLatencyMs: number | null;
    maxLatencyMs: number | null;
    avgCpuPct: number | null;
    avgMemoryUsedMb: number | null;
}

export interface DiscoveredServer extends VirtfusionSnapshot {
    alreadyImported: boolean;
}

function parseDetails(raw: string): ServerDetails {
    try {
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === "object" ? (parsed as ServerDetails) : {};
    } catch {
        return {};
    }
}

function toPublic(row: ServerRow): PublicServer {
    const { tokenEnc: _ignored, tokenHint: _hintIgnored, userId: _owner, detailsJson, ...rest } = row;
    return {
        ...rest,
        details: parseDetails(detailsJson),
    };
}

function requireRow(userId: string, id: string): ServerRow {
    const row = db
        .select()
        .from(vpsServers)
        .where(and(eq(vpsServers.id, id), eq(vpsServers.userId, userId)))
        .get();
    if (!row) throw new HttpError(404, "Server not found.");
    return row;
}

interface TransitionMeta {
    hostname: string;
    primaryIp: string;
    powerState: string;
}

function formatDowntimeDuration(ms: number): string {
    const minutes = Math.max(1, Math.round(ms / 60_000));
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
}

function notifyTransition(
    row: ServerRow,
    transition: "down" | "recovered",
    reason: string,
    meta: TransitionMeta,
    now: number,
    downtimeMs?: number
): void {
    const name = row.label || meta.hostname || row.serverId;
    const targetParts = [meta.hostname, meta.primaryIp].filter(Boolean);
    const targetLine = targetParts.length > 0 ? targetParts.join(" · ") : `Server #${row.serverId}`;
    const timeStr = new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const route = `/servers/${row.id}`;

    const payload =
        transition === "down"
            ? {
                  title: `🔴 ${name} is Offline`,
                  body: [
                      targetLine,
                      `${reason || "Server is unreachable"} · Power: ${meta.powerState}`,
                      `Detected at ${timeStr} · Tap to open server controls`,
                  ].join("\n"),
                  data: { route, link: route, serverId: row.id, status: "down" },
                  tag: `server-${row.id}`,
                  color: "#e05d6f",
              }
            : {
                  title: `🟢 ${name} is Back Online`,
                  body: [
                      targetLine,
                      `Power: ${meta.powerState}${downtimeMs ? ` · Downtime: ${formatDowntimeDuration(downtimeMs)}` : ""}`,
                      `Recovered at ${timeStr} · Tap to view telemetry`,
                  ].join("\n"),
                  data: { route, link: route, serverId: row.id, status: "recovered" },
                  tag: `server-${row.id}`,
                  color: "#52d193",
              };

    void sendPushToUser(row.userId, payload).catch((error) => {
        logger.warn(`Push notification failed for server ${row.id}: ${error instanceof Error ? error.message : String(error)}`);
    });
}

function recordTransition(
    row: ServerRow,
    nextStatus: "online" | "offline",
    reason: string,
    now: number,
    meta: TransitionMeta
): void {
    const openEvent = db
        .select()
        .from(vpsDowntimeEvents)
        .where(and(eq(vpsDowntimeEvents.serverId, row.id), isNull(vpsDowntimeEvents.endedAt)))
        .orderBy(desc(vpsDowntimeEvents.startedAt))
        .get();

    if (nextStatus === "offline" && !openEvent) {
        db.insert(vpsDowntimeEvents)
            .values({
                id: randomUUID(),
                serverId: row.id,
                userId: row.userId,
                status: "down",
                reason,
                startedAt: now,
                endedAt: null,
                acknowledged: false,
            })
            .run();
        logger.warn(`VPS offline: ${row.label || meta.hostname || row.serverId} (${reason})`);
        notifyTransition(row, "down", reason, meta, now);
    } else if (nextStatus === "online" && openEvent) {
        db.update(vpsDowntimeEvents)
            .set({ status: "recovered", endedAt: now })
            .where(eq(vpsDowntimeEvents.id, openEvent.id))
            .run();
        logger.info(`VPS recovered: ${row.label || meta.hostname || row.serverId}`);
        notifyTransition(row, "recovered", "", meta, now, now - openEvent.startedAt);
    }
}

function downsampleLogs(rows: MetricLogRow[], maxPoints = 360): MetricLogRow[] {
    if (rows.length <= maxPoints) return rows;
    const step = rows.length / maxPoints;
    const sampled: MetricLogRow[] = [];
    for (let i = 0; i < maxPoints - 1; i += 1) {
        sampled.push(rows[Math.floor(i * step)]);
    }
    sampled.push(rows[rows.length - 1]);
    return sampled;
}

function summarizeLogs(rows: MetricLogRow[], range: LogRange): ServerLogSummary {
    const totalChecks = rows.length;
    if (totalChecks === 0) {
        return {
            range,
            totalChecks: 0,
            downChecks: 0,
            uptimePct: null,
            avgLatencyMs: null,
            minLatencyMs: null,
            maxLatencyMs: null,
            avgCpuPct: null,
            avgMemoryUsedMb: null,
        };
    }

    let downChecks = 0;
    let latencySum = 0;
    let latencyCount = 0;
    let minLatency: number | null = null;
    let maxLatency: number | null = null;
    let cpuSum = 0;
    let cpuCount = 0;
    let memSum = 0;
    let memCount = 0;

    for (const row of rows) {
        if (row.status === "offline") downChecks += 1;
        if (row.latencyMs !== null) {
            latencySum += row.latencyMs;
            latencyCount += 1;
            minLatency = minLatency === null ? row.latencyMs : Math.min(minLatency, row.latencyMs);
            maxLatency = maxLatency === null ? row.latencyMs : Math.max(maxLatency, row.latencyMs);
        }
        if (row.cpuPct !== null) {
            cpuSum += row.cpuPct;
            cpuCount += 1;
        }
        if (row.memoryUsedMb !== null) {
            memSum += row.memoryUsedMb;
            memCount += 1;
        }
    }

    const uptimePct = Math.round(((totalChecks - downChecks) / totalChecks) * 10000) / 100;
    return {
        range,
        totalChecks,
        downChecks,
        uptimePct,
        avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
        minLatencyMs: minLatency,
        maxLatencyMs: maxLatency,
        avgCpuPct: cpuCount > 0 ? Math.round((cpuSum / cpuCount) * 10) / 10 : null,
        avgMemoryUsedMb: memCount > 0 ? Math.round(memSum / memCount) : null,
    };
}

export function pruneOldServerLogs(now = Date.now()): number {
    const cutoff = now - LOG_RETENTION_MS;
    const result = db.delete(vpsMetricLogs).where(lt(vpsMetricLogs.checkedAt, cutoff)).run();
    return result.changes;
}

export function listServers(userId: string): { servers: PublicServer[]; alerts: DowntimeAlert[] } {
    const rows = db
        .select()
        .from(vpsServers)
        .where(eq(vpsServers.userId, userId))
        .orderBy(asc(vpsServers.sortOrder), desc(vpsServers.createdAt))
        .all();

    const byId = new Map(rows.map((row) => [row.id, row]));
    const rawAlerts = db
        .select()
        .from(vpsDowntimeEvents)
        .where(and(eq(vpsDowntimeEvents.userId, userId), eq(vpsDowntimeEvents.acknowledged, false)))
        .orderBy(desc(vpsDowntimeEvents.startedAt))
        .limit(20)
        .all();

    const alerts: DowntimeAlert[] = rawAlerts.map((event) => {
        const server = byId.get(event.serverId);
        return {
            ...event,
            serverLabel: server?.label || server?.hostname || server?.serverId || "VPS",
            panelUrl: server?.panelUrl ?? "",
        };
    });

    return { servers: rows.map(toPublic), alerts };
}

export function getServerLogs(
    userId: string,
    id: string,
    range: LogRange = "7d"
): { logs: MetricLogRow[]; recentLogs: MetricLogRow[]; summary: ServerLogSummary } {
    const row = requireRow(userId, id);
    const since = Date.now() - RANGE_MS[range];

    const allInRange = db
        .select()
        .from(vpsMetricLogs)
        .where(and(eq(vpsMetricLogs.serverId, row.id), eq(vpsMetricLogs.userId, userId), gte(vpsMetricLogs.checkedAt, since)))
        .orderBy(asc(vpsMetricLogs.checkedAt))
        .all();

    const recentLogs = db
        .select()
        .from(vpsMetricLogs)
        .where(and(eq(vpsMetricLogs.serverId, row.id), eq(vpsMetricLogs.userId, userId)))
        .orderBy(desc(vpsMetricLogs.checkedAt))
        .limit(50)
        .all();

    return {
        logs: downsampleLogs(allInRange),
        recentLogs,
        summary: summarizeLogs(allInRange, range),
    };
}

export function getServer(
    userId: string,
    id: string,
    range: LogRange = "7d"
): {
    server: PublicServer;
    events: EventRow[];
    logs: MetricLogRow[];
    recentLogs: MetricLogRow[];
    summary: ServerLogSummary;
} {
    const row = requireRow(userId, id);
    const events = db
        .select()
        .from(vpsDowntimeEvents)
        .where(and(eq(vpsDowntimeEvents.serverId, row.id), eq(vpsDowntimeEvents.userId, userId)))
        .orderBy(desc(vpsDowntimeEvents.startedAt))
        .limit(50)
        .all();
    const { logs, recentLogs, summary } = getServerLogs(userId, id, range);
    return { server: toPublic(row), events, logs, recentLogs, summary };
}

export async function refreshServer(userId: string, id: string): Promise<PublicServer> {
    const row = requireRow(userId, id);
    const apiToken = decryptSecret(row.tokenEnc, row.userId, row.id);
    const now = Date.now();

    try {
        const snapshot = await fetchVirtfusionServer(row.panelUrl, row.serverId, apiToken);
        const nextStatus = snapshot.status;
        const reason = snapshot.suspended
            ? "Server is suspended"
            : nextStatus === "offline"
              ? `Power state is ${snapshot.powerState}`
              : "";

        if (nextStatus !== "unknown") {
            recordTransition(row, nextStatus, reason, now, {
                hostname: snapshot.hostname || row.hostname,
                primaryIp: snapshot.primaryIp || row.primaryIp,
                powerState: snapshot.powerState,
            });
        }

        db.update(vpsServers)
            .set({
                label: row.label || snapshot.name || row.serverId,
                hostname: snapshot.hostname,
                primaryIp: snapshot.primaryIp,
                suspended: snapshot.suspended,
                powerState: snapshot.powerState,
                detailsJson: JSON.stringify(snapshot.details),
                lastStatus: nextStatus,
                lastError: reason,
                lastCheckedAt: now,
                lastDownAt: nextStatus === "offline" ? (row.lastStatus === "offline" ? row.lastDownAt : now) : row.lastDownAt,
                updatedAt: now,
            })
            .where(eq(vpsServers.id, row.id))
            .run();

        db.insert(vpsMetricLogs)
            .values({
                id: randomUUID(),
                serverId: row.id,
                userId: row.userId,
                status: nextStatus,
                powerState: snapshot.powerState,
                latencyMs: snapshot.metrics.latencyMs,
                cpuPct: snapshot.metrics.cpuPct,
                memoryUsedMb: snapshot.metrics.memoryUsedMb,
                diskUsedGb: snapshot.metrics.diskUsedGb,
                bandwidthUsedGb: snapshot.metrics.bandwidthUsedGb,
                error: reason,
                checkedAt: now,
            })
            .run();
    } catch (error) {
        const reason = error instanceof Error ? error.message : "Could not reach VirtFusion.";
        recordTransition(row, "offline", reason, now, {
            hostname: row.hostname,
            primaryIp: row.primaryIp,
            powerState: "unknown",
        });

        db.update(vpsServers)
            .set({
                lastStatus: "offline",
                lastError: reason,
                lastCheckedAt: now,
                lastDownAt: row.lastStatus === "offline" ? row.lastDownAt : now,
                updatedAt: now,
            })
            .where(eq(vpsServers.id, row.id))
            .run();

        db.insert(vpsMetricLogs)
            .values({
                id: randomUUID(),
                serverId: row.id,
                userId: row.userId,
                status: "offline",
                powerState: "unknown",
                latencyMs: null,
                cpuPct: null,
                memoryUsedMb: null,
                diskUsedGb: null,
                bandwidthUsedGb: null,
                error: reason,
                checkedAt: now,
            })
            .run();
    }

    return toPublic(requireRow(userId, id));
}

export async function discoverServers(
    userId: string,
    input: DiscoverServersInput
): Promise<{ servers: DiscoveredServer[] }> {
    const discovered = await fetchVirtfusionServers(input.panelUrl, input.apiToken);
    const existing = db
        .select({ panelUrl: vpsServers.panelUrl, serverId: vpsServers.serverId })
        .from(vpsServers)
        .where(eq(vpsServers.userId, userId))
        .all();

    const normalizedPanel = input.panelUrl.toLowerCase();
    const existingIds = new Set(
        existing
            .filter((row) => row.panelUrl.toLowerCase() === normalizedPanel)
            .map((row) => row.serverId)
    );

    return {
        servers: discovered.map((item) => ({
            ...item,
            alreadyImported: existingIds.has(item.serverId),
        })),
    };
}

export async function importServers(
    userId: string,
    input: ImportServersInput
): Promise<{ imported: PublicServer[]; skipped: number }> {
    const existing = db
        .select({ panelUrl: vpsServers.panelUrl, serverId: vpsServers.serverId })
        .from(vpsServers)
        .where(eq(vpsServers.userId, userId))
        .all();

    const normalizedPanel = input.panelUrl.toLowerCase();
    const existingIds = new Set(
        existing
            .filter((row) => row.panelUrl.toLowerCase() === normalizedPanel)
            .map((row) => row.serverId)
    );

    const imported: PublicServer[] = [];
    let skipped = 0;

    for (const item of input.servers) {
        if (existingIds.has(item.serverId)) {
            skipped += 1;
            continue;
        }
        existingIds.add(item.serverId);
        const created = await createServer(userId, {
            label: item.label ?? "",
            groupName: input.groupName ?? "",
            panelUrl: input.panelUrl,
            serverId: item.serverId,
            apiToken: input.apiToken,
        });
        imported.push(created);
    }

    return { imported, skipped };
}

export async function createServer(userId: string, input: CreateServerInput): Promise<PublicServer> {
    const id = randomUUID();
    const now = Date.now();
    const tokenEnc = encryptSecret(input.apiToken, userId, id);
    const tokenHint = input.apiToken.slice(-4);

    db.insert(vpsServers)
        .values({
            id,
            userId,
            label: input.label,
            groupName: input.groupName ?? "",
            sortOrder: 0,
            panelUrl: input.panelUrl,
            serverId: input.serverId,
            tokenEnc,
            tokenHint,
            lastStatus: "unknown",
            powerState: "unknown",
            hostname: "",
            primaryIp: "",
            suspended: false,
            detailsJson: "{}",
            lastError: "",
            lastCheckedAt: null,
            lastDownAt: null,
            updatedAt: now,
        })
        .run();

    return refreshServer(userId, id);
}

export async function updateServer(userId: string, id: string, input: UpdateServerInput): Promise<PublicServer> {
    const row = requireRow(userId, id);
    const now = Date.now();
    const shouldRefresh =
        (input.panelUrl !== undefined && input.panelUrl !== row.panelUrl) ||
        (input.serverId !== undefined && input.serverId !== row.serverId) ||
        input.apiToken !== undefined;

    db.update(vpsServers)
        .set({
            ...(input.label !== undefined ? { label: input.label } : {}),
            ...(input.groupName !== undefined ? { groupName: input.groupName } : {}),
            ...(input.panelUrl !== undefined ? { panelUrl: input.panelUrl } : {}),
            ...(input.serverId !== undefined ? { serverId: input.serverId } : {}),
            ...(input.apiToken !== undefined
                ? { tokenEnc: encryptSecret(input.apiToken, userId, id), tokenHint: input.apiToken.slice(-4) }
                : {}),
            updatedAt: now,
        })
        .where(eq(vpsServers.id, id))
        .run();

    if (input.label !== undefined && input.label.trim() && input.label !== row.label) {
        try {
            const activePanel = input.panelUrl ?? row.panelUrl;
            const activeServerId = input.serverId ?? row.serverId;
            const activeToken = input.apiToken ?? decryptSecret(row.tokenEnc, row.userId, row.id);
            await renameVirtfusionServer(activePanel, activeServerId, activeToken, input.label.trim());
        } catch (error) {
            logger.warn(
                `Remote VirtFusion rename failed for server ${row.id}: ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    if (shouldRefresh) return refreshServer(userId, id);
    return toPublic(requireRow(userId, id));
}

export function deleteServer(userId: string, id: string): void {
    requireRow(userId, id);
    db.delete(vpsServers).where(and(eq(vpsServers.id, id), eq(vpsServers.userId, userId))).run();
}

export async function powerServer(userId: string, id: string, action: PowerAction): Promise<PublicServer> {
    const row = requireRow(userId, id);
    const apiToken = decryptSecret(row.tokenEnc, row.userId, row.id);
    await sendVirtfusionPower(row.panelUrl, row.serverId, apiToken, action);
    return refreshServer(userId, id);
}

export function reorderServers(userId: string, input: ReorderServersInput): PublicServer[] {
    const now = Date.now();
    db.transaction((tx) => {
        for (const item of input.items) {
            tx.update(vpsServers)
                .set({
                    sortOrder: item.sortOrder,
                    ...(item.groupName !== undefined ? { groupName: item.groupName } : {}),
                    updatedAt: now,
                })
                .where(and(eq(vpsServers.id, item.id), eq(vpsServers.userId, userId)))
                .run();
        }
    });
    return listServers(userId).servers;
}

export function ackAlert(userId: string, alertId: string): void {
    const existing = db
        .select()
        .from(vpsDowntimeEvents)
        .where(and(eq(vpsDowntimeEvents.id, alertId), eq(vpsDowntimeEvents.userId, userId)))
        .get();
    if (!existing) throw new HttpError(404, "Alert not found.");
    db.update(vpsDowntimeEvents)
        .set({ acknowledged: true })
        .where(eq(vpsDowntimeEvents.id, alertId))
        .run();
}
