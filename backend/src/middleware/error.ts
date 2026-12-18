import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../utils/httpError.ts";
import { logger } from "../utils/logger.ts";

export const notFound: RequestHandler = () => {
    throw new HttpError(404, "Not found.");
};

/** Turns every failure into `{ message, errors }`. */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) {
        next(error);
        return;
    }
    if (error instanceof HttpError) {
        res.status(error.status).json({ message: error.message, errors: error.errors });
        return;
    }
    if (error?.type === "entity.parse.failed") {
        res.status(400).json({ message: "The request body is not valid JSON.", errors: {} });
        return;
    }
    if (error?.type === "entity.too.large") {
        res.status(413).json({ message: "The request is too large.", errors: {} });
        return;
    }
    logger.error(`${req.method} ${req.path} failed`, error);
    res.status(500).json({ message: "Something went wrong. Please try again.", errors: {} });
};
