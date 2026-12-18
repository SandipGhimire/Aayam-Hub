/**
 * Sets the login of the app's only user: `pnpm user:set`. Creates the user the first time, and changes the username
 * and password after that.
 */
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { closeDatabase, runMigrations } from "../config/db.ts";
import { newUserSchema } from "../schemas/auth.schema.ts";
import { getOnlyUser, setOnlyUser } from "../services/auth.service.ts";
import { HttpError } from "../utils/httpError.ts";
import { logger } from "../utils/logger.ts";

let hidden = false;
/** Shows what is typed, except while a password is entered. */
const output = new Writable({
    write(chunk, _encoding, done) {
        if (!hidden) stdout.write(chunk);
        done();
    },
});
const input = createInterface({ input: stdin, output, terminal: stdin.isTTY });
const lines = input[Symbol.asyncIterator]();

async function ask(question: string, { hide = false } = {}): Promise<string> {
    stdout.write(question);
    hidden = hide;
    const { value } = await lines.next();
    hidden = false;
    if (hide) stdout.write("\n");
    return value ?? "";
}

async function run(): Promise<boolean> {
    runMigrations();
    const current = getOnlyUser();
    if (current) {
        logger.warn(`This replaces the login of ${current.username} and signs out its devices. Its data is kept.`);
    }

    const username = await ask("Username: ");
    const password = await ask("Password (8 to 72 characters, not shown): ", { hide: true });
    const repeated = await ask("Password again: ", { hide: true });

    if (password !== repeated) {
        logger.error("The passwords do not match.");
        return false;
    }
    const result = newUserSchema.safeParse({ username, password });
    if (!result.success) {
        for (const issue of result.error.issues) logger.error(issue.message);
        return false;
    }
    const user = await setOnlyUser(result.data);
    logger.success(`Login set for ${user.username}. You can sign in now.`);
    return true;
}

try {
    if (!(await run())) process.exitCode = 1;
} catch (error) {
    if (error instanceof HttpError) logger.error(error.message);
    else logger.error("Could not set the login", error);
    process.exitCode = 1;
} finally {
    input.close();
    closeDatabase();
}
