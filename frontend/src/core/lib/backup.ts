import { concatBytes } from "@/core/utils/bytes.util";
import type { OtpDetails } from "@/core/types/authenticator/authenticator.type";

/*
 * The `.auth.bak` format of the older Authenticator app, unchanged so that files work in both:
 * "AUTHVLT1", rounds (4 bytes, little endian), salt (16), IV (12), then AES-256-GCM encrypted JSON.
 */

const MAGIC = new TextEncoder().encode("AUTHVLT1");
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const HEADER_LENGTH = MAGIC.length + 4 + SALT_LENGTH + IV_LENGTH;
const ROUNDS = 600_000;
/** A damaged file could ask for billions of rounds and freeze the app. */
const MAX_ROUNDS = 10_000_000;

export const MIN_PASSWORD_LENGTH = 10;

/** A backup that can't be opened. The message is meant for the user. */
export class BackupError extends Error {}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export function backupFileName(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("");
  const time = [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join("");
  return `authenticator_${day}${time}.auth.bak`;
}

export function isBackupFile(bytes: Uint8Array): boolean {
  return bytes.length > HEADER_LENGTH && MAGIC.every((byte, index) => byte === bytes[index]);
}

export async function encryptBackup(accounts: OtpDetails[], password: string): Promise<Uint8Array<ArrayBuffer>> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const rounds = new Uint8Array(4);
  new DataView(rounds.buffer).setUint32(0, ROUNDS, true);

  const text = new TextEncoder().encode(
    JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), accounts }),
  );
  const key = await deriveKey(password, salt, ROUNDS);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, text));
  return concatBytes(MAGIC, rounds, salt, iv, encrypted);
}

/** The accounts in a backup, still to be checked one by one with `readOtpDetails`. */
export async function decryptBackup(bytes: Uint8Array<ArrayBuffer>, password: string): Promise<Partial<OtpDetails>[]> {
  if (!isBackupFile(bytes)) throw new BackupError("This file is not an Authenticator backup.");

  let offset = MAGIC.length;
  const take = (length: number) => bytes.slice(offset, (offset += length));
  const rounds = new DataView(take(4).buffer).getUint32(0, true);
  const salt = take(SALT_LENGTH);
  const iv = take(IV_LENGTH);
  if (rounds < 1 || rounds > MAX_ROUNDS) throw new BackupError("This backup file is damaged.");

  const key = await deriveKey(password, salt, rounds);
  let text: ArrayBuffer;
  try {
    text = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.slice(offset));
  } catch {
    throw new BackupError("Wrong password, or the file is damaged.");
  }

  try {
    const { accounts } = JSON.parse(new TextDecoder().decode(text)) as { accounts: unknown };
    if (Array.isArray(accounts)) return accounts.filter((account) => typeof account === "object" && account !== null);
  } catch {
    // Reported below.
  }
  throw new BackupError("This backup file is damaged.");
}
