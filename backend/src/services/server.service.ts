import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../config/db.ts";
import { vpsDowntimeEvents, vpsServers } from "../db/schema.ts";
import type { CreateServerInput, PowerAction, UpdateServerInput } from "../schemas/server.schema.ts";
import { HttpError } from "../utils/httpError.ts";
import { logger } from "../utils/logger.ts";
import { decryptSecret, encryptSecret } from "./crypto.service.ts";
import { fetchVirtfusionServer, sendVirtfusionPower } from "./virtfusion.service.ts";

type ServerRow = typeof vpsServers.$inferSelect;
type EventRow = typeof vpsDowntimeEvents.$inferSelect;

export interface PublicServer {
    id: string;
    label: string;
    panelUrl: string;
    serverId: string;
    tokenHint: string;
    lastStatus: "online" | "offline" | "unknown";
    powerState: string;
    hostname: string;
    primaryIp: string;
    suspended: boolean;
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

function toPublic(row: ServerRow): PublicServer {
    const { tokenEnc: _ignored, userId: _owner, ...rest } = row;
    return rest;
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

function recordTransition(row: ServerRow, nextStatus: "online" | "offline", reason: string, now: number): void {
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
        logger.warn(`VPS offline: ${row.label || row.hostname || row.serverId} (${reason})`);
    } else if (nextStatus === "online" && openEvent) {
        db.update(vpsDowntimeEvents)
            .set({ status: "recovered", endedAt: now })
            .where(eq(vpsDowntimeEvents.id, openEvent.id))
            .run();
        logger.info(`VPS recovered: ${row.label || row.hostname || row.serverId}`);
    }
}

export function listServers(userId: string): { servers: PublicServer[]; alerts: DowntimeAlert[] } {
    const rows = db
        .select()
        .from(vpsServers)
        .where(eq(vpsServers.userId, userId))
        .orderBy(desc(vpsServers.createdAt))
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

export function getServer(userId: string, id: string): { server: PublicServer; events: EventRow[] } {
    const row = requireRow(userId, id);
    const events = db
        .select()
        .from(vpsDowntimeEvents)
        .where(and(eq(vpsDowntimeEvents.serverId, row.id), eq(vpsDowntimeEvents.userId, userId)))
        .orderBy(desc(vpsDowntimeEvents.startedAt))
        .limit(50)
        .all();
    return { server: toPublic(row), events };
}

export async function refreshServer(userId: string, id: string): Promise<PublicServer> {
    const row = requireRow(userId, id);
    const apiToken = decryptSecret(row.tokenEnc, row.userId, row.id);
    const now = Date.now();

    try {
        const snapshot = await fetchVirtfusionServer(row.panelUrl, row.serverId, apiToken);
        const nextStatus = snapshot.isOnline ? "online" : "offline";
        const reason = snapshot.suspended
            ? "Server is suspended"
            : nextStatus === "offline"
              ? `Power state is ${snapshot.powerState}`
              : "";

        recordTransition(row, nextStatus, reason, now);

        db.update(vpsServers)
            .set({
                label: row.label || snapshot.name || row.serverId,
                hostname: snapshot.hostname,
                primaryIp: snapshot.primaryIp,
                suspended: snapshot.suspended,
                powerState: snapshot.powerState,
                lastStatus: nextStatus,
                lastError: reason,
                lastCheckedAt: now,
                lastDownAt: nextStatus === "offline" ? (row.lastStatus === "offline" ? row.lastDownAt : now) : row.lastDownAt,
                updatedAt: now,
            })
            .where(eq(vpsServers.id, row.id))
            .run();
    } catch (error) {
        const reason = error instanceof Error ? error.message : "Could not reach VirtFusion.";
        recordTransition(row, "offline", reason, now);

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
    }

    return toPublic(requireRow(userId, id));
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
            panelUrl: input.panelUrl,
            serverId: input.serverId,
            tokenEnc,
            tokenHint,
            lastStatus: "unknown",
            powerState: "unknown",
            hostname: "",
            primaryIp: "",
            suspended: false,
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
            ...(input.panelUrl !== undefined ? { panelUrl: input.panelUrl } : {}),
            ...(input.serverId !== undefined ? { serverId: input.serverId } : {}),
            ...(input.apiToken !== undefined
                ? { tokenEnc: encryptSecret(input.apiToken, userId, id), tokenHint: input.apiToken.slice(-4) }
                : {}),
            updatedAt: now,
        })
        .where(eq(vpsServers.id, id))
        .run();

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
