import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.ts";
import { validate } from "../middleware/validate.ts";
import { getPushStatus, registerDeviceToken, sendPushToUser, unregisterDeviceToken } from "../services/push.service.ts";
import { sendData } from "../utils/response.ts";

const registerSchema = z.object({
    provider: z.enum(["fcm", "apns"]),
    target: z.string().trim().min(10, "Push token is too short.").max(4096),
});

const unregisterSchema = z.object({
    target: z.string().trim().min(10).max(4096),
});

const testPushSchema = z.object({
    title: z.string().trim().min(1).max(120).default("Aayam Hub"),
    body: z.string().trim().min(1).max(500).default("Tap to open Subscriptions."),
    route: z.string().trim().min(1).max(200).default("/money/subscriptions"),
});

export function notificationsRoutes(): Router {
    const router = Router();
    router.use(requireAuth);

    router.get("/status", (req, res) => {
        sendData(res, getPushStatus(req.userId));
    });

    router.post("/token", validate(registerSchema), (req, res) => {
        const { provider, target } = req.body as z.infer<typeof registerSchema>;
        registerDeviceToken(req.userId, provider, target);
        sendData(res, null, "Push token saved.");
    });

    router.delete("/token", validate(unregisterSchema), (req, res) => {
        const { target } = req.body as z.infer<typeof unregisterSchema>;
        unregisterDeviceToken(req.userId, target);
        sendData(res, null, "Push token removed.");
    });

    router.post("/test", validate(testPushSchema), async (req, res) => {
        const { title, body, route } = req.body as z.infer<typeof testPushSchema>;
        const result = await sendPushToUser(req.userId, { title, body, data: { route } });
        sendData(res, result);
    });

    return router;
}
