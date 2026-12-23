/**
 * Adds a demo user with sample accounts for development: `pnpm db:seed`. The login matches the Bruno Example
 * environment. A user who is there already keeps everything, and only gets the default categories they never had.
 * The demo user also gets sample Money data, if there is none yet.
 */
import { closeDatabase, runMigrations } from "../config/db.ts";
import { createAccountSchema } from "../schemas/authenticator.schema.ts";
import { createAccount } from "../services/account.service.ts";
import { createUser, getOnlyUser } from "../services/auth.service.ts";
import { addMissingCategories } from "../services/money/category.service.ts";
import { createWorkspace, listWorkspaces } from "../services/workspace.service.ts";
import { logger } from "../utils/logger.ts";
import { seedMoney } from "./seedMoney.ts";

const DEMO_USER = { username: "admin", password: "admin@123" };

async function seed(): Promise<void> {
    // The login above is public, so it must never exist on a real server.
    if (process.env.NODE_ENV === "production") throw new Error("Seeding is not allowed in production.");

    runMigrations();
    const existing = getOnlyUser();
    if (existing) {
        const added = addMissingCategories(existing.id);
        const isSeeded = existing.username === DEMO_USER.username && seedMoney(existing.id);
        logger.info(`${existing.username} already exists. Added ${added} default categories.`);
        if (isSeeded) logger.info("Added sample Money data.");
        return;
    }
    const user = await createUser(DEMO_USER);
    const defaultId = listWorkspaces(user.id)[0]?.id;
    const workId = createWorkspace(user.id, { name: "Work", color: "#f0b429" }).id;

    const accounts = [
        { workspaceId: defaultId, name: "GitHub", username: "demo", secret: "JBSWY3DPEHPK3PXP", pinned: true },
        { workspaceId: defaultId, name: "Google", username: "demo@example.com", secret: "KRSXG5CTMVRXEZLU" },
        { workspaceId: workId, name: "AWS", secret: "GEZDGNBVGY3TQOJQ", algorithm: "SHA256", digits: 8 },
    ];
    for (const account of accounts) createAccount(user.id, createAccountSchema.parse(account));
    seedMoney(user.id);

    logger.success(`Demo user added with ${accounts.length} accounts: ${DEMO_USER.username} / ${DEMO_USER.password}`);
}

try {
    await seed();
} catch (error) {
    logger.error("Seeding failed", error);
    process.exitCode = 1;
} finally {
    closeDatabase();
}
