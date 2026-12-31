import { createSign, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq } from "drizzle-orm";
import { db } from "../config/db.ts";
import { env } from "../config/env.ts";
import { deviceTokens } from "../db/schema.ts";
import { logger } from "../utils/logger.ts";

interface ServiceAccount {
    project_id: string;
    client_email: string;
    private_key: string;
}

export interface PushPayload {
    title: string;
    body: string;
    data?: Record<string, string>;
    tag?: string;
    color?: string;
}

const backendRoot = fileURLToPath(new URL("../../", import.meta.url));
let cachedAccount: ServiceAccount | null | undefined;
let cachedToken: { value: string; expiresAt: number } | null = null;

function loadServiceAccount(): ServiceAccount | null {
    if (cachedAccount !== undefined) return cachedAccount;
    const rawPath = env.FIREBASE_SERVICE_ACCOUNT_PATH.trim();
    if (!rawPath) {
        cachedAccount = null;
        return null;
    }
    const file = resolve(backendRoot, rawPath);
    if (!existsSync(file)) {
        cachedAccount = null;
        return null;
    }
    try {
        const parsed = JSON.parse(readFileSync(file, "utf8")) as Partial<ServiceAccount>;
        if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
            logger.warn("Firebase service account JSON is missing required fields.");
            cachedAccount = null;
            return null;
        }
        cachedAccount = parsed as ServiceAccount;
        return cachedAccount;
    } catch {
        logger.warn("Could not read Firebase service account JSON.");
        cachedAccount = null;
        return null;
    }
}

function base64Url(input: string | Buffer): string {
    return Buffer.from(input).toString("base64url");
}

async function getAccessToken(account: ServiceAccount): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (cachedToken && cachedToken.expiresAt > now + 60) {
        return cachedToken.value;
    }

    const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64Url(
        JSON.stringify({
            iss: account.client_email,
            scope: "https://www.googleapis.com/auth/firebase.messaging",
            aud: "https://oauth2.googleapis.com/token",
            iat: now,
            exp: now + 3600,
        })
    );
    const unsigned = `${header}.${claims}`;
    const signer = createSign("RSA-SHA256");
    signer.update(unsigned);
    const signature = base64Url(signer.sign(account.private_key));
    const assertion = `${unsigned}.${signature}`;

    const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion,
        }),
        signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
        throw new Error(`Google OAuth token request failed (HTTP ${response.status})`);
    }
    const payload = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!payload.access_token) {
        throw new Error("Google OAuth response did not include an access_token.");
    }

    cachedToken = {
        value: payload.access_token,
        expiresAt: now + (payload.expires_in ?? 3600),
    };
    return cachedToken.value;
}

export function registerDeviceToken(userId: string, provider: "fcm" | "apns", token: string): void {
    const now = Date.now();
    const existing = db.select().from(deviceTokens).where(eq(deviceTokens.token, token)).get();
    if (existing) {
        db.update(deviceTokens)
            .set({ userId, provider, updatedAt: now })
            .where(eq(deviceTokens.id, existing.id))
            .run();
        return;
    }

    db.insert(deviceTokens)
        .values({
            id: randomUUID(),
            userId,
            provider,
            token,
            updatedAt: now,
        })
        .run();
}

export function unregisterDeviceToken(userId: string, token: string): void {
    db.delete(deviceTokens)
        .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.token, token)))
        .run();
}

export function getPushStatus(userId: string) {
    const account = loadServiceAccount();
    const rows = db.select().from(deviceTokens).where(eq(deviceTokens.userId, userId)).all();
    return {
        firebaseConfigured: Boolean(account),
        tokenCount: rows.length,
        tokens: rows.map((row) => ({
            id: row.id,
            provider: row.provider,
            hint: row.token.slice(-6),
            updatedAt: row.updatedAt,
        })),
    };
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<{ sent: number }> {
    const account = loadServiceAccount();
    if (!account) return { sent: 0 };

    const rows = db.select().from(deviceTokens).where(eq(deviceTokens.userId, userId)).all();
    const fcmRows = rows.filter((row) => row.provider === "fcm");
    if (fcmRows.length === 0) return { sent: 0 };

    const accessToken = await getAccessToken(account);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`;

    let sent = 0;
    for (const row of fcmRows) {
        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    message: {
                        token: row.token,
                        notification: { title: payload.title, body: payload.body },
                        data: payload.data ?? {},
                        android: {
                            priority: "HIGH",
                            notification: {
                                channel_id: "alerts",
                                ...(payload.tag ? { tag: payload.tag } : {}),
                                ...(payload.color ? { color: payload.color } : {}),
                            },
                        },
                    },
                }),
                signal: AbortSignal.timeout(10_000),
            });

            if (response.ok) {
                sent++;
            } else {
                const text = await response.text();
                if (response.status === 404 || text.includes("UNREGISTERED")) {
                    db.delete(deviceTokens).where(eq(deviceTokens.id, row.id)).run();
                } else {
                    logger.warn(`FCM send failed (HTTP ${response.status})`);
                }
            }
        } catch {
            logger.warn("FCM send failed due to a network error.");
        }
    }

    return { sent };
}
