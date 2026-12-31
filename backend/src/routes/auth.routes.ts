import { Router } from "express";
import { requireAuth } from "../middleware/auth.ts";
import { limitRequests } from "../middleware/rateLimit.ts";
import { validate } from "../middleware/validate.ts";
import { loginSchema, refreshTokenSchema, type LoginInput, type RefreshTokenInput } from "../schemas/auth.schema.ts";
import { getUser, login } from "../services/auth.service.ts";
import { revokeTokens, rotateTokens } from "../services/token.service.ts";
import { isTurnstileEnabled, verifyTurnstileToken } from "../services/turnstile.service.ts";
import { sendData } from "../utils/response.ts";

export function authRoutes(): Router {
    const router = Router();

    router.get("/config", (_req, res) => {
        sendData(res, { turnstileEnabled: isTurnstileEnabled() });
    });

    router.post("/login", limitRequests(20), validate(loginSchema), async (req, res) => {
        const input = req.body as LoginInput;
        await verifyTurnstileToken(input.turnstileToken, req.ip);
        sendData(res, await login(input), "Signed in.");
    });

    router.post("/refresh", limitRequests(100), validate(refreshTokenSchema), (req, res) => {
        sendData(res, rotateTokens((req.body as RefreshTokenInput).refreshToken));
    });

    router.post("/logout", validate(refreshTokenSchema), (req, res) => {
        revokeTokens((req.body as RefreshTokenInput).refreshToken);
        sendData(res, null, "Signed out.");
    });

    router.get("/me", requireAuth, (req, res) => {
        sendData(res, getUser(req.userId));
    });

    return router;
}
