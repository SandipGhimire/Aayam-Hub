import { db } from "../config/db.ts";
import { vpsServers } from "../db/schema.ts";
import { logger } from "../utils/logger.ts";
import { pruneOldServerLogs, refreshServer } from "./server.service.ts";

export const SERVER_CHECK_INTERVAL_MS = 5 * 60 * 1000;

let timer: ReturnType<typeof setInterval> | null = null;
let isRunning = false;

export async function runServerChecks(): Promise<void> {
    if (isRunning) return;
    isRunning = true;
    try {
        const rows = db.select({ id: vpsServers.id, userId: vpsServers.userId }).from(vpsServers).all();
        await Promise.allSettled(rows.map((row) => refreshServer(row.userId, row.id)));
        pruneOldServerLogs();
    } catch (error) {
        logger.error("Server monitor check failed", error);
    } finally {
        isRunning = false;
    }
}

export function startServerMonitor(intervalMs = SERVER_CHECK_INTERVAL_MS): void {
    if (timer) return;
    timer = setInterval(() => {
        void runServerChecks();
    }, intervalMs);
    timer.unref();
}

export function stopServerMonitor(): void {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
}
