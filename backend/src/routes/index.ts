import { Router } from "express";
import { authRoutes } from "./auth.routes.ts";
import { authenticatorRoutes } from "./authenticator.routes.ts";
import { moneyRoutes } from "./money.routes.ts";
import { serverRoutes } from "./servers.routes.ts";
import { notificationsRoutes } from "./notifications.routes.ts";

export function apiRoutes(): Router {
    const router = Router();

    // Responses carry tokens and secrets, so nothing between here and the app may keep them.
    router.use((_req, res, next) => {
        res.set("Cache-Control", "no-store");
        next();
    });

    router.get("/health", (_req, res) => {
        res.json({ ok: true, timestamp: new Date().toISOString() });
    });
    router.use("/auth", authRoutes());
    router.use("/authenticator", authenticatorRoutes());
    router.use("/money", moneyRoutes());
    router.use("/servers", serverRoutes());
    router.use("/notifications", notificationsRoutes());

    return router;
}
