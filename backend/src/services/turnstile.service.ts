import { env } from "../config/env.ts";
import { HttpError } from "../utils/httpError.ts";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function isTurnstileEnabled(): boolean {
    return env.TURNSTILE_SECRET_KEY.length > 0;
}

export async function verifyTurnstileToken(token: string | undefined, remoteIp?: string): Promise<void> {
    if (!isTurnstileEnabled()) return;

    const cleanToken = token?.trim() ?? "";
    if (!cleanToken) {
        throw new HttpError(400, "Please complete the verification challenge.");
    }

    const body = new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: cleanToken,
    });
    if (remoteIp) {
        body.set("remoteip", remoteIp);
    }

    let response: Response;
    try {
        response = await fetch(SITEVERIFY_URL, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body,
            signal: AbortSignal.timeout(8_000),
        });
    } catch {
        throw new HttpError(502, "Could not reach verification service. Please try again.");
    }

    if (!response.ok) {
        throw new HttpError(502, "Verification service error. Please try again.");
    }

    const result = (await response.json()) as { success?: boolean };
    if (!result.success) {
        throw new HttpError(403, "Verification failed. Please try again.");
    }
}
