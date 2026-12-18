import type { RequestHandler } from "express";
import { verifyAccessToken } from "../services/token.service.ts";
import { HttpError } from "../utils/httpError.ts";

declare global {
    namespace Express {
        interface Request {
            /** Set by `requireAuth`. */
            userId: string;
        }
    }
}

/** Accepts only requests with a valid access token. */
export const requireAuth: RequestHandler = (req, _res, next) => {
    const [scheme, token] = (req.headers.authorization ?? "").split(" ");
    const userId = scheme?.toLowerCase() === "bearer" && token ? verifyAccessToken(token) : null;
    if (!userId) throw new HttpError(401, "Please sign in.");
    req.userId = userId;
    next();
};
