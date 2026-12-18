import { rateLimit } from "express-rate-limit";

/** Allows `limit` requests per client IP every 15 minutes. */
export function limitRequests(limit: number) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        handler: (_req, res) => {
            res.status(429).json({ message: "Too many attempts. Please wait and try again.", errors: {} });
        },
    });
}
