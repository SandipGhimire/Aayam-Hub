import { z } from "zod";

const id = z.uuid().toLowerCase();

const workspaceFields = {
    name: z.string().trim().min(1, "Enter a name.").max(100),
    color: z.string().regex(/^#[0-9a-f]{6}$/i, "Use a color such as #7ec1f0."),
};

const accountFields = {
    workspaceId: id,
    name: z.string().trim().min(1, "Enter a name.").max(200),
    username: z.string().trim().max(200),
    pinned: z.boolean(),
};

const hasChange = (value: object) => Object.keys(value).length > 0;
const noChange = { message: "Send at least one field to change." };

/** `id` is optional. The app makes its own, so it can add things offline and safely send them twice. */
export const createWorkspaceSchema = z.strictObject({ id: id.optional(), ...workspaceFields });

export const updateWorkspaceSchema = z.strictObject(workspaceFields).partial().refine(hasChange, noChange);

export const createAccountSchema = z.strictObject({
    id: id.optional(),
    ...accountFields,
    username: accountFields.username.default(""),
    pinned: accountFields.pinned.default(false),
    secret: z
        .string()
        .max(1024)
        .transform((value) => value.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase())
        .pipe(z.string().regex(/^[A-Z2-7]{2,}$/, "The secret must be Base32 (letters A-Z and digits 2-7).")),
    algorithm: z.enum(["SHA1", "SHA256", "SHA512"]).default("SHA1"),
    digits: z.union([z.literal(6), z.literal(8)]).default(6),
    period: z.number().int().min(1).max(86_400).default(30),
});

/** The secret and code settings are fixed once added, so sending them here is an error. */
export const updateAccountSchema = z.strictObject(accountFields).partial().refine(hasChange, noChange);

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
