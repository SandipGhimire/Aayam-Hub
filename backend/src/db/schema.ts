import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Milliseconds since the epoch. */
const createdAt = () =>
    integer("created_at")
        .notNull()
        .$defaultFn(() => Date.now());

export const users = sqliteTable("users", {
    id: text("id").primaryKey(),
    username: text("username").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
});

export const refreshTokens = sqliteTable(
    "refresh_tokens",
    {
        id: text("id").primaryKey(),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        /** Shared by every token that descends from one login, so they can be revoked together. */
        familyId: text("family_id").notNull(),
        tokenHash: text("token_hash").notNull().unique(),
        /** The token issued in exchange for this one. Set means this token has been used. */
        replacedById: text("replaced_by_id"),
        expiresAt: integer("expires_at").notNull(),
        revokedAt: integer("revoked_at"),
    },
    (table) => [index("refresh_tokens_family_idx").on(table.familyId)]
);

export const authWorkspaces = sqliteTable(
    "auth_workspaces",
    {
        id: text("id").primaryKey(),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        name: text("name").notNull(),
        color: text("color").notNull(),
        createdAt: createdAt(),
    },
    (table) => [index("auth_workspaces_user_idx").on(table.userId)]
);

/** One 2FA entry, such as GitHub. It sits in one workspace and is deleted with it. */
export const authAccounts = sqliteTable(
    "auth_accounts",
    {
        id: text("id").primaryKey(),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        workspaceId: text("workspace_id")
            .notNull()
            .references(() => authWorkspaces.id, { onDelete: "cascade" }),
        name: text("name").notNull(),
        username: text("username").notNull(),
        /** Encrypted, see crypto.service.ts. */
        secretEnc: text("secret_enc").notNull(),
        algorithm: text("algorithm", { enum: ["SHA1", "SHA256", "SHA512"] }).notNull(),
        digits: integer("digits").$type<6 | 8>().notNull(),
        period: integer("period").notNull(),
        pinned: integer("pinned", { mode: "boolean" }).notNull(),
        createdAt: createdAt(),
    },
    (table) => [
        index("auth_accounts_user_idx").on(table.userId),
        index("auth_accounts_workspace_idx").on(table.workspaceId),
    ]
);
