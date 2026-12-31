import { Router } from "express";
import { requireAuth } from "../middleware/auth.ts";
import { validate } from "../middleware/validate.ts";
import {
    createServerSchema,
    discoverServersSchema,
    importServersSchema,
    parseLogRange,
    powerActionSchema,
    reorderServersSchema,
    updateServerSchema,
    type CreateServerInput,
    type DiscoverServersInput,
    type ImportServersInput,
    type PowerAction,
    type ReorderServersInput,
    type UpdateServerInput,
} from "../schemas/server.schema.ts";
import {
    ackAlert,
    createServer,
    deleteServer,
    discoverServers,
    getServer,
    getServerLogs,
    importServers,
    listServers,
    powerServer,
    refreshServer,
    reorderServers,
    updateServer,
} from "../services/server.service.ts";
import { sendData } from "../utils/response.ts";

export function serverRoutes(): Router {
    const router = Router();
    router.use(requireAuth);

    router.get("/", (req, res) => {
        sendData(res, listServers(req.userId));
    });

    router.post("/", validate(createServerSchema), async (req, res) => {
        const server = await createServer(req.userId, req.body as CreateServerInput);
        sendData(res, server, "Server added.", 201);
    });

    router.post("/discover", validate(discoverServersSchema), async (req, res) => {
        const result = await discoverServers(req.userId, req.body as DiscoverServersInput);
        sendData(res, result);
    });

    router.post("/import", validate(importServersSchema), async (req, res) => {
        const result = await importServers(req.userId, req.body as ImportServersInput);
        sendData(res, result, `Imported ${result.imported.length} server(s).`, 201);
    });

    router.post("/reorder", validate(reorderServersSchema), (req, res) => {
        const servers = reorderServers(req.userId, req.body as ReorderServersInput);
        sendData(res, { servers }, "Order saved.");
    });

    router.post("/alerts/:alertId/ack", (req, res) => {
        ackAlert(req.userId, String(req.params.alertId));
        sendData(res, null, "Alert dismissed.");
    });

    router
        .route("/:id")
        .get((req, res) => {
            const range = parseLogRange(req.query.range);
            sendData(res, getServer(req.userId, String(req.params.id), range));
        })
        .patch(validate(updateServerSchema), async (req, res) => {
            const server = await updateServer(req.userId, String(req.params.id), req.body as UpdateServerInput);
            sendData(res, server, "Server updated.");
        })
        .delete((req, res) => {
            deleteServer(req.userId, String(req.params.id));
            sendData(res, null, "Server deleted.");
        });

    router.get("/:id/logs", (req, res) => {
        const range = parseLogRange(req.query.range);
        sendData(res, getServerLogs(req.userId, String(req.params.id), range));
    });

    router.post("/:id/refresh", async (req, res) => {
        const server = await refreshServer(req.userId, String(req.params.id));
        sendData(res, server, "Status updated.");
    });

    router.post("/:id/power", validate(powerActionSchema), async (req, res) => {
        const { action } = req.body as { action: PowerAction };
        const server = await powerServer(req.userId, String(req.params.id), action);
        sendData(res, server, `Power ${action} sent.`);
    });

    return router;
}
