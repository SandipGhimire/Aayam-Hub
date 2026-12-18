import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../config/db.ts";
import { authWorkspaces } from "../db/schema.ts";
import type { CreateWorkspaceInput, UpdateWorkspaceInput } from "../schemas/authenticator.schema.ts";
import { HttpError } from "../utils/httpError.ts";

/** The columns sent to the app. */
const fields = {
    id: authWorkspaces.id,
    name: authWorkspaces.name,
    color: authWorkspaces.color,
    createdAt: authWorkspaces.createdAt,
};

const owned = (userId: string, id: string) => and(eq(authWorkspaces.id, id), eq(authWorkspaces.userId, userId));

export function listWorkspaces(userId: string) {
    return db
        .select(fields)
        .from(authWorkspaces)
        .where(eq(authWorkspaces.userId, userId))
        .orderBy(asc(authWorkspaces.createdAt), asc(authWorkspaces.id))
        .all();
}

export function getWorkspace(userId: string, id: string) {
    const workspace = db.select(fields).from(authWorkspaces).where(owned(userId, id)).get();
    if (!workspace) throw new HttpError(404, "Workspace not found.");
    return workspace;
}

/** Adds a workspace. An id that is already there means a repeated request, so nothing is added again. */
export function createWorkspace(userId: string, { id = randomUUID(), name, color }: CreateWorkspaceInput) {
    db.insert(authWorkspaces).values({ id, userId, name, color }).onConflictDoNothing().run();
    return getWorkspace(userId, id);
}

export function updateWorkspace(userId: string, id: string, changes: UpdateWorkspaceInput) {
    db.update(authWorkspaces).set(changes).where(owned(userId, id)).run();
    return getWorkspace(userId, id);
}

/** Deletes a workspace and every account in it. The last one is refused. */
export function deleteWorkspace(userId: string, id: string): void {
    getWorkspace(userId, id);
    if (listWorkspaces(userId).length === 1) throw new HttpError(409, "At least one workspace must remain.");
    db.delete(authWorkspaces).where(owned(userId, id)).run();
}
