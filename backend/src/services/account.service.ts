import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../config/db.ts";
import { authAccounts } from "../db/schema.ts";
import type { CreateAccountInput, UpdateAccountInput } from "../schemas/authenticator.schema.ts";
import { HttpError } from "../utils/httpError.ts";
import { decryptSecret, encryptSecret } from "./crypto.service.ts";
import { listWorkspaces } from "./workspace.service.ts";

const owned = (userId: string, id: string) => and(eq(authAccounts.id, id), eq(authAccounts.userId, userId));

/** An account as the app sees it: with its secret readable and without internal columns. */
function toAccount({ userId, secretEnc, ...account }: typeof authAccounts.$inferSelect) {
    return { ...account, secret: decryptSecret(secretEnc, userId, account.id) };
}

function assertWorkspace(userId: string, workspaceId: string): void {
    if (listWorkspaces(userId).some((workspace) => workspace.id === workspaceId)) return;
    const message = "This workspace does not exist.";
    throw new HttpError(422, message, { workspaceId: [message] });
}

export function listAccounts(userId: string) {
    return db
        .select()
        .from(authAccounts)
        .where(eq(authAccounts.userId, userId))
        .orderBy(asc(authAccounts.createdAt), asc(authAccounts.id))
        .all()
        .map(toAccount);
}

export function getAccount(userId: string, id: string) {
    const account = db.select().from(authAccounts).where(owned(userId, id)).get();
    if (!account) throw new HttpError(404, "Account not found.");
    return toAccount(account);
}

/** Adds an account. An id that is already there means a repeated request, so nothing is added again. */
export function createAccount(userId: string, { id = randomUUID(), secret, ...account }: CreateAccountInput) {
    assertWorkspace(userId, account.workspaceId);
    db.insert(authAccounts)
        .values({ ...account, id, userId, secretEnc: encryptSecret(secret, userId, id) })
        .onConflictDoNothing()
        .run();
    return getAccount(userId, id);
}

/** Renames, pins or moves an account. */
export function updateAccount(userId: string, id: string, changes: UpdateAccountInput) {
    getAccount(userId, id);
    if (changes.workspaceId) assertWorkspace(userId, changes.workspaceId);
    db.update(authAccounts).set(changes).where(owned(userId, id)).run();
    return getAccount(userId, id);
}

export function deleteAccount(userId: string, id: string): void {
    getAccount(userId, id);
    db.delete(authAccounts).where(owned(userId, id)).run();
}
