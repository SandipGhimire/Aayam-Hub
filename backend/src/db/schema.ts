import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Milliseconds since the epoch. */
const createdAt = () =>
    integer("created_at")
        .notNull()
        .$defaultFn(() => Date.now());

export const users = sqliteTable("users", {
    id: text("id").primaryKey(),
    username: text("username").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    /** The number of the user's latest change in Money. See services/money/store.ts. */
    moneyRevision: integer("money_revision").notNull().default(0),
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

/** Columns of every Money table. Rows are only marked as deleted, so that other devices hear about it. */
const moneyRow = () => ({
    id: text("id").primaryKey(),
    userId: text("user_id")
        .notNull()
        .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    /** The number of the change that last touched this row. */
    revision: integer("revision").notNull(),
    deletedAt: integer("deleted_at"),
});

/*
 * Amounts are whole numbers: rupees for NPR, cents for USD. Prices are rupees per dollar with two decimals, so
 * 135.00 is 13500. Dates are English ones, such as 2026-12-25. Balances are worked out by the app.
 */

/** Where the user's money is. */
export const moneyAccounts = sqliteTable(
    "money_accounts",
    {
        ...moneyRow(),
        name: text("name").notNull(),
        color: text("color").notNull(),
        type: text("type", { enum: ["cash", "bank", "wallet"] }).notNull(),
        currency: text("currency", { enum: ["NPR", "USD"] }).notNull(),
        openingBalance: integer("opening_balance").notNull(),
        openingDate: text("opening_date").notNull(),
        /** What the opening dollars cost. */
        openingPrice: integer("opening_price"),
        archived: integer("archived", { mode: "boolean" }).notNull(),
    },
    (table) => [index("money_accounts_revision_idx").on(table.userId, table.revision)]
);

/** Who the user collects from or gives to. Balances are in rupees: above zero, they owe the user. */
export const moneyPeople = sqliteTable(
    "money_people",
    {
        ...moneyRow(),
        name: text("name").notNull(),
        phone: text("phone").notNull(),
        note: text("note").notNull(),
        openingBalance: integer("opening_balance").notNull(),
        openingDate: text("opening_date").notNull(),
        dueDate: text("due_date"),
        archived: integer("archived", { mode: "boolean" }).notNull(),
    },
    (table) => [index("money_people_revision_idx").on(table.userId, table.revision)]
);

export const moneyCategories = sqliteTable(
    "money_categories",
    {
        ...moneyRow(),
        name: text("name").notNull(),
        kind: text("kind", { enum: ["income", "expense"] }).notNull(),
        icon: text("icon").notNull(),
        color: text("color").notNull(),
        archived: integer("archived", { mode: "boolean" }).notNull(),
    },
    (table) => [index("money_categories_revision_idx").on(table.userId, table.revision)]
);

/** What the user pays again and again. A renewal adds an expense and moves the dates. */
export const moneySubscriptions = sqliteTable(
    "money_subscriptions",
    {
        ...moneyRow(),
        name: text("name").notNull(),
        color: text("color").notNull(),
        currency: text("currency", { enum: ["NPR", "USD"] }).notNull(),
        /** What the next renewal is expected to cost. */
        amount: integer("amount").notNull(),
        /** The account that usually pays. */
        accountId: text("account_id").references(() => moneyAccounts.id),
        categoryId: text("category_id")
            .notNull()
            .references(() => moneyCategories.id),
        /** Every 3 months is 3 and "month". */
        cycleCount: integer("cycle_count").notNull(),
        cycleUnit: text("cycle_unit", { enum: ["day", "week", "month", "year"] }).notNull(),
        renewDate: text("renew_date").notNull(),
        /** How long before a renewal the reminder starts, for this and later renewals. */
        remindDays: integer("remind_days").notNull(),
        /** The day the reminder starts. Follows from the two above, unless the user chose another day. */
        alertDate: text("alert_date").notNull(),
        note: text("note").notNull(),
        /** Cancelled by the user. */
        archived: integer("archived", { mode: "boolean" }).notNull(),
    },
    (table) => [
        index("money_subscriptions_revision_idx").on(table.userId, table.revision),
        index("money_subscriptions_alert_idx").on(table.alertDate),
    ]
);

/** Everything that happened. Which columns a type uses is checked in services/money/transaction.service.ts. */
export const moneyTransactions = sqliteTable(
    "money_transactions",
    {
        ...moneyRow(),
        type: text("type", { enum: ["income", "expense", "contra", "give", "take", "correction"] }).notNull(),
        date: text("date").notNull(),
        accountId: text("account_id").references(() => moneyAccounts.id),
        /** In the currency of the account, or rupees when there is only a person. */
        amount: integer("amount").notNull(),
        toAccountId: text("to_account_id").references(() => moneyAccounts.id),
        /** In the currency of the target account, before the charge. */
        toAmount: integer("to_amount"),
        /** In the currency of the account that pays it. */
        charge: integer("charge").notNull(),
        chargeFrom: text("charge_from", { enum: ["account", "toAccount"] }),
        price: integer("price"),
        personId: text("person_id").references(() => moneyPeople.id),
        categoryId: text("category_id").references(() => moneyCategories.id),
        /** The subscription that this expense renewed. */
        subscriptionId: text("subscription_id").references(() => moneySubscriptions.id),
        note: text("note").notNull(),
    },
    (table) => [
        index("money_transactions_revision_idx").on(table.userId, table.revision),
        index("money_transactions_account_idx").on(table.accountId),
        index("money_transactions_to_account_idx").on(table.toAccountId),
        index("money_transactions_person_idx").on(table.personId),
        index("money_transactions_category_idx").on(table.categoryId),
        index("money_transactions_subscription_idx").on(table.subscriptionId),
    ]
);

/** Tracked VirtFusion VPS instances. API tokens are encrypted at rest via crypto.service.ts. */
export const vpsServers = sqliteTable(
    "vps_servers",
    {
        id: text("id").primaryKey(),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        label: text("label").notNull(),
        panelUrl: text("panel_url").notNull(),
        serverId: text("server_id").notNull(),
        tokenEnc: text("token_enc").notNull(),
        tokenHint: text("token_hint").notNull(),
        lastStatus: text("last_status", { enum: ["online", "offline", "unknown"] })
            .notNull()
            .default("unknown"),
        powerState: text("power_state").notNull().default("unknown"),
        hostname: text("hostname").notNull().default(""),
        primaryIp: text("primary_ip").notNull().default(""),
        suspended: integer("suspended", { mode: "boolean" }).notNull().default(false),
        groupName: text("group_name").notNull().default(""),
        sortOrder: integer("sort_order").notNull().default(0),
        detailsJson: text("details_json").notNull().default("{}"),
        lastError: text("last_error").notNull().default(""),
        lastCheckedAt: integer("last_checked_at"),
        lastDownAt: integer("last_down_at"),
        createdAt: createdAt(),
        updatedAt: integer("updated_at").notNull(),
    },
    (table) => [index("vps_servers_user_idx").on(table.userId)]
);

/** Downtime incidents recorded by the 5-minute status checker. */
export const vpsDowntimeEvents = sqliteTable(
    "vps_downtime_events",
    {
        id: text("id").primaryKey(),
        serverId: text("server_id")
            .notNull()
            .references(() => vpsServers.id, { onDelete: "cascade" }),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        status: text("status", { enum: ["down", "recovered"] }).notNull(),
        reason: text("reason").notNull(),
        startedAt: integer("started_at").notNull(),
        endedAt: integer("ended_at"),
        acknowledged: integer("acknowledged", { mode: "boolean" }).notNull().default(false),
        createdAt: createdAt(),
    },
    (table) => [
        index("vps_downtime_server_idx").on(table.serverId, table.startedAt),
        index("vps_downtime_user_ack_idx").on(table.userId, table.acknowledged),
    ]
);

/** 5-minute check snapshots and resource metrics, retained for 30 days. */
export const vpsMetricLogs = sqliteTable(
    "vps_metric_logs",
    {
        id: text("id").primaryKey(),
        serverId: text("server_id")
            .notNull()
            .references(() => vpsServers.id, { onDelete: "cascade" }),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        status: text("status", { enum: ["online", "offline", "unknown"] }).notNull(),
        powerState: text("power_state").notNull(),
        latencyMs: integer("latency_ms"),
        cpuPct: real("cpu_pct"),
        memoryUsedMb: real("memory_used_mb"),
        diskUsedGb: real("disk_used_gb"),
        bandwidthUsedGb: real("bandwidth_used_gb"),
        error: text("error").notNull().default(""),
        checkedAt: integer("checked_at").notNull(),
    },
    (table) => [
        index("vps_metric_logs_server_time_idx").on(table.serverId, table.checkedAt),
        index("vps_metric_logs_checked_at_idx").on(table.checkedAt),
    ]
);

/** Registered push notification tokens (FCM / APNs) per user device. */
export const deviceTokens = sqliteTable(
    "device_tokens",
    {
        id: text("id").primaryKey(),
        userId: text("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        provider: text("provider", { enum: ["fcm", "apns"] }).notNull(),
        token: text("token").notNull().unique(),
        createdAt: createdAt(),
        updatedAt: integer("updated_at").notNull(),
    },
    (table) => [index("device_tokens_user_idx").on(table.userId)]
);
