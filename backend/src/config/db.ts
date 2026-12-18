import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "../db/schema.ts";
import { env } from "./env.ts";

const backendRoot = fileURLToPath(new URL("../../", import.meta.url));

function openDatabase() {
    if (env.DATABASE_PATH === ":memory:") return new Database(":memory:");
    const file = resolve(backendRoot, env.DATABASE_PATH);
    mkdirSync(dirname(file), { recursive: true });
    return new Database(file);
}

const sqlite = openDatabase();
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });

/** The database, or a transaction on it. */
export type Executor = Pick<typeof db, "select" | "insert" | "update" | "delete">;

export function runMigrations(): void {
    migrate(db, { migrationsFolder: resolve(backendRoot, "drizzle") });
}

export function closeDatabase(): void {
    sqlite.close();
}
