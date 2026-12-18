import { randomBytes, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { after } from "node:test";

interface Reply {
    status: number;
    message: string;
    data: any;
    errors: Record<string, string[]>;
}

/** Starts the API on a free port with an empty in-memory database. Call it once per test file. */
export async function startApi() {
    Object.assign(process.env, {
        DATABASE_PATH: ":memory:",
        JWT_SECRET: randomBytes(48).toString("base64"),
        ENCRYPTION_KEY: randomBytes(32).toString("base64"),
        LOG_LEVEL: "silent",
    });
    // Imported here because the config is read from the environment on import.
    const { createApp } = await import("../src/app.ts");
    const { closeDatabase, db, runMigrations } = await import("../src/config/db.ts");
    const { createUser } = await import("../src/services/auth.service.ts");
    const { issueTokens } = await import("../src/services/token.service.ts");

    runMigrations();
    const server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

    after(() => {
        server.close();
        server.closeAllConnections();
        closeDatabase();
    });

    const request = async (method: string, path: string, body?: unknown, token?: string): Promise<Reply> => {
        const response = await fetch(baseUrl + path, {
            method,
            headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: body === undefined || typeof body === "string" ? body : JSON.stringify(body),
        });
        return { status: response.status, ...((await response.json()) as Omit<Reply, "status">) };
    };
    const post = (path: string, body: unknown, token?: string) => request("POST", path, body, token);

    const newUser = async () => {
        const credentials = { username: `user-${randomUUID()}`, password: "correct horse battery" };
        const { id } = await createUser(credentials);
        return { id, ...credentials, ...issueTokens(id) };
    };

    return { baseUrl, db, request, post, newUser };
}
