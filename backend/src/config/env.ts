import { z } from "zod";
import { logger } from "../utils/logger.ts";

const envSchema = z.object({
    PORT: z.coerce.number().int().min(0).max(65535).default(3001),
    DATABASE_PATH: z.string().min(1).default("./data/personal.db"),
    JWT_SECRET: z.string().min(32, "must be at least 32 characters"),
    ENCRYPTION_KEY: z
        .base64("must be base64")
        .transform((value) => Buffer.from(value, "base64"))
        .refine((key) => key.length === 32, "must be exactly 32 bytes"),
    CORS_ORIGINS: z
        .string()
        .default("https://appassets.androidplatform.net,app://local,http://localhost:5173")
        .transform((value) =>
            value
                .split(",")
                .map((origin) => origin.trim())
                .filter(Boolean)
        ),
    LOG_LEVEL: z.enum(["silent", "error", "warn", "info"]).default("info"),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    FIREBASE_SERVICE_ACCOUNT_PATH: z.string().default("./secret/google-service-secret.json"),
    TURNSTILE_SECRET_KEY: z.string().trim().default(""),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    logger.error("Invalid environment. Check .env against .env.example:");
    for (const issue of result.error.issues) logger.error(`${issue.path.join(".")}: ${issue.message}`);
    process.exit(1);
}

export const env = result.data;
