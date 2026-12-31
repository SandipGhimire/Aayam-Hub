import { z } from "zod";

const panelUrlSchema = z
    .string()
    .trim()
    .url("Enter a valid VirtFusion panel URL.")
    .refine((value) => /^https?:\/\//i.test(value), "Panel URL must start with http:// or https://.")
    .transform((value) => value.replace(/\/+$/, ""));

const serverIdSchema = z
    .union([z.string(), z.number().int().positive()])
    .transform((value) => String(value).trim())
    .refine((value) => value.length > 0 && value.length <= 64, "Enter a valid VirtFusion server ID.");

export const createServerSchema = z.object({
    label: z.string().trim().max(80).optional().default(""),
    groupName: z.string().trim().max(60).optional().default(""),
    panelUrl: panelUrlSchema,
    serverId: serverIdSchema,
    apiToken: z.string().trim().min(8, "API token is too short.").max(4096),
});

export const updateServerSchema = z
    .object({
        label: z.string().trim().max(80).optional(),
        groupName: z.string().trim().max(60).optional(),
        panelUrl: panelUrlSchema.optional(),
        serverId: serverIdSchema.optional(),
        apiToken: z.string().trim().min(8, "API token is too short.").max(4096).optional(),
    })
    .refine((value) => Object.keys(value).length > 0, "Nothing to update.");

export const powerActionSchema = z.object({
    action: z.enum(["boot", "shutdown", "restart", "poweroff"]),
});

export const discoverServersSchema = z.object({
    panelUrl: panelUrlSchema,
    apiToken: z.string().trim().min(8, "API token is too short.").max(4096),
});

export const importServersSchema = z.object({
    panelUrl: panelUrlSchema,
    apiToken: z.string().trim().min(8, "API token is too short.").max(4096),
    groupName: z.string().trim().max(60).optional().default(""),
    servers: z
        .array(
            z.object({
                serverId: serverIdSchema,
                label: z.string().trim().max(80).optional().default(""),
            })
        )
        .min(1, "Select at least one server to import.")
        .max(100),
});

export const reorderServersSchema = z.object({
    items: z
        .array(
            z.object({
                id: z.string().trim().min(1),
                sortOrder: z.number().int().min(0),
                groupName: z.string().trim().max(60).optional(),
            })
        )
        .min(1)
        .max(200),
});

export type LogRange = "24h" | "7d" | "30d";

export function parseLogRange(value: unknown): LogRange {
    if (value === "24h" || value === "7d" || value === "30d") return value;
    return "7d";
}

export type CreateServerInput = z.infer<typeof createServerSchema>;
export type UpdateServerInput = z.infer<typeof updateServerSchema>;
export type PowerAction = z.infer<typeof powerActionSchema>["action"];
export type DiscoverServersInput = z.infer<typeof discoverServersSchema>;
export type ImportServersInput = z.infer<typeof importServersSchema>;
export type ReorderServersInput = z.infer<typeof reorderServersSchema>;
