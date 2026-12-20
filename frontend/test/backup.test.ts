/// <reference types="node" />

import { createCipheriv, pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";

import { backupFileName, BackupError, decryptBackup, encryptBackup, isBackupFile } from "@/core/lib/backup";
import { toOtpDetails } from "@/core/lib/otp";
import { account } from "./helpers";

const accounts = [toOtpDetails(account("GitHub", { username: "demo" })), toOtpDetails(account("Google"))];
const PASSWORD = "correct horse battery";

/** Writes a file from the format's description alone, without the code under test. */
function writeFile(content: string, rounds = 1000): Uint8Array<ArrayBuffer> {
  const salt = Buffer.alloc(16, 1);
  const iv = Buffer.alloc(12, 2);
  const count = Buffer.alloc(4);
  count.writeUInt32LE(rounds);
  const cipher = createCipheriv("aes-256-gcm", pbkdf2Sync(PASSWORD, salt, Math.min(rounds, 1000), 32, "sha256"), iv);
  const encrypted = Buffer.concat([cipher.update(content), cipher.final(), cipher.getAuthTag()]);
  return Uint8Array.from(Buffer.concat([Buffer.from("AUTHVLT1"), count, salt, iv, encrypted]));
}

describe("backup files", () => {
  it("open with the password they were saved with", async () => {
    const bytes = await encryptBackup(accounts, PASSWORD);
    expect(isBackupFile(bytes)).toBe(true);
    expect(await decryptBackup(bytes, PASSWORD)).toEqual(accounts);
    await expect(decryptBackup(bytes, "something else")).rejects.toThrow("Wrong password");
  });

  it("open when another program wrote them", async () => {
    const bytes = writeFile(JSON.stringify({ version: 1, exportedAt: "2026-01-01T00:00:00.000Z", accounts }));
    expect(await decryptBackup(bytes, PASSWORD)).toEqual(accounts);
  });

  it("are refused when damaged", async () => {
    const changed = await encryptBackup(accounts, PASSWORD);
    changed[changed.length - 1]! ^= 1;
    await expect(decryptBackup(changed, PASSWORD)).rejects.toThrow(BackupError);
    await expect(decryptBackup(writeFile("not json"), PASSWORD)).rejects.toThrow("damaged");
    await expect(decryptBackup(writeFile("{}", 4_000_000_000), PASSWORD)).rejects.toThrow("damaged");
    await expect(decryptBackup(new Uint8Array(100), PASSWORD)).rejects.toThrow("not an Authenticator backup");
  });

  it("are named by date and time", () => {
    expect(backupFileName(new Date(2026, 0, 2, 3, 4, 5))).toBe("authenticator_20260102030405.auth.bak");
  });
});
