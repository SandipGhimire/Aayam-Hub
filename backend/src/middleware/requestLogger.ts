import type { RequestHandler } from "express";
import { logger } from "../utils/logger.ts";

/** Logs each finished request. The query string and body are left out, since they can hold private data. */
export const requestLogger: RequestHandler = (req, res, next) => {
    const startedAt = performance.now();
    res.once("finish", () => {
        const path = req.originalUrl.split("?")[0] ?? "";
        logger.request(req.method, path, res.statusCode, Math.round(performance.now() - startedAt));
    });
    next();
};
