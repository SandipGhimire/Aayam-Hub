import { Router } from "express";
import { requireAuth } from "../middleware/auth.ts";
import { validate } from "../middleware/validate.ts";
import {
    createServerSchema,
    powerActionSchema,
    updateServerSchema,
    type CreateServerInput,
    type PowerAction,
    type UpdateServerInput,
} from "../schemas/server.schema.ts";
import {
    ackAlert,
    createServer,
    deleteServer,
    getServer,
    listServers,
    powerServer,
    refreshServer,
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

    router.post("/alerts/:alertId/ack", (req, res) => {
        ackAlert(req.userId, String(req.params.alertId));
        sendData(res, null, "Alert dismissed.");
    });

    router
        .route("/:id")
        .get((req, res) => {
            sendData(res, getServer(req.userId, String(req.params.id)));
        })
        .patch(validate(updateServerSchema), async (req, res) => {
            const server = await updateServer(req.userId, String(req.params.id), req.body as UpdateServerInput);
            sendData(res, server, "Server updated.");
        })
        .delete((req, res) => {
            deleteServer(req.userId, String(req.params.id));
            sendData(res, null, "Server deleted.");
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
