import chalk from "chalk";

const LEVELS = { silent: 0, error: 1, warn: 2, info: 3 };
type Level = keyof typeof LEVELS;

/** Read straight from the environment, because env.ts uses the logger to report its own problems. */
const isEnabled = (level: Level) => LEVELS[level] <= (LEVELS[process.env.LOG_LEVEL as Level] ?? LEVELS.info);

const time = () => chalk.gray(new Date().toLocaleTimeString("en-GB"));

/**
 * The stack to print for an error. Database errors repeat the query's values in their own message, so their
 * underlying cause is used instead. Other properties, such as a request body, are never printed.
 */
function describe(error: unknown): string {
    const source = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    return source instanceof Error ? (source.stack ?? source.message) : "Unknown error";
}

const statusColor = (status: number) => {
    if (status >= 500) return chalk.red;
    if (status >= 400) return chalk.yellow;
    return chalk.green;
};

/** Console output for the whole backend. Never pass it passwords, tokens or OTP secrets. */
export const logger = {
    info(message: string): void {
        if (isEnabled("info")) console.log(time(), chalk.blue("ℹ info   "), message);
    },
    success(message: string): void {
        if (isEnabled("info")) console.log(time(), chalk.green("✔ success"), message);
    },
    warn(message: string): void {
        if (isEnabled("warn")) console.warn(time(), chalk.yellow("⚠ warn   "), message);
    },
    /** Prints `message`, followed by the stack of `error` when given. */
    error(message: string, error?: unknown): void {
        if (!isEnabled("error")) return;
        console.error(time(), chalk.red("✖ error  "), message);
        if (error !== undefined) console.error(chalk.gray(describe(error)));
    },
    request(method: string, path: string, status: number, ms: number): void {
        if (!isEnabled("info")) return;
        const label = chalk.magenta("→ request");
        const result = statusColor(status)(status);
        console.log(time(), label, chalk.bold(method.padEnd(6)), path, result, chalk.gray(`${ms}ms`));
    },
};
