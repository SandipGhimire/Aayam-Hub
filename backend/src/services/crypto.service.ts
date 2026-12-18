import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "../config/env.ts";

const VERSION = "v1";

/** Ties a ciphertext to its row, so it cannot be moved to another user or account. */
const context = (userId: string, accountId: string) => Buffer.from(`${userId}:${accountId}`);

/** Encrypts an OTP secret with AES-256-GCM as `v1:iv:tag:ciphertext`. */
export function encryptSecret(secret: string, userId: string, accountId: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", env.ENCRYPTION_KEY, iv);
    cipher.setAAD(context(userId, accountId));
    const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    return [VERSION, ...[iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64"))].join(":");
}

/** Reverses {@link encryptSecret}. Throws when the key is wrong or the value was changed or moved. */
export function decryptSecret(stored: string, userId: string, accountId: string): string {
    const [version, iv, tag, ciphertext] = stored.split(":");
    if (version !== VERSION || !iv || !tag || !ciphertext) {
        throw new Error(`Account ${accountId} has an unreadable secret`);
    }
    const decipher = createDecipheriv("aes-256-gcm", env.ENCRYPTION_KEY, Buffer.from(iv, "base64"), {
        authTagLength: 16,
    });
    decipher.setAAD(context(userId, accountId));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}
