import { z } from "zod";

const username = z.string().trim().toLowerCase().min(1, "Enter your username.").max(254);

/** The login set by `pnpm user:set` or the seeder. There is no public sign-up. */
export const newUserSchema = z.object({
    username,
    password: z
        .string()
        .min(8, "Use at least 8 characters.")
        // bcrypt ignores everything after 72 bytes.
        .refine((value) => Buffer.byteLength(value) <= 72, "Use at most 72 characters."),
});

export const loginSchema = z.object({
    username,
    password: z.string().min(1, "Enter your password.").max(1000),
    turnstileToken: z.string().trim().max(4096).optional(),
});

export const refreshTokenSchema = z.object({
    refreshToken: z.string().min(1).max(200),
});

export type NewUserInput = z.infer<typeof newUserSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
