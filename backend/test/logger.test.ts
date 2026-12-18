import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { stripVTControlCharacters } from "node:util";
import { logger } from "../src/utils/logger.ts";

const captured: string[] = [];
for (const method of ["log", "warn", "error"] as const) {
    mock.method(console, method, (...parts: unknown[]) => {
        captured.push(stripVTControlCharacters(parts.join(" ")));
    });
}
afterEach(() => {
    captured.length = 0;
});

test("LOG_LEVEL hides less important messages", () => {
    const logAll = () => {
        logger.info("a");
        logger.success("b");
        logger.request("GET", "/", 200, 1);
        logger.warn("c");
        logger.error("d");
        return captured.splice(0).length;
    };
    const counts = ["info", "warn", "error", "silent"].map((level) => {
        process.env.LOG_LEVEL = level;
        return logAll();
    });
    delete process.env.LOG_LEVEL;
    assert.deepEqual(counts, [5, 2, 1, 0]);
});

test("query values and extra properties of an error are not printed", () => {
    const error = new Error("Failed query, params: hunter2", { cause: new Error("UNIQUE constraint failed") });
    logger.error("Saving failed", Object.assign(error, { body: "hunter2" }));
    const output = captured.join("\n");
    assert.match(output, /Saving failed/);
    assert.match(output, /UNIQUE constraint failed/);
    assert.doesNotMatch(output, /hunter2/);
});
