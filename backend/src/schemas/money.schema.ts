import { z } from "zod";

/** Small enough that an amount times a price is still exact. */
const MAX_AMOUNT = 10_000_000_000;
const MAX_PRICE = 100_000;

const id = z.uuid().toLowerCase();
const name = z.string().trim().min(1, "Enter a name.").max(100);
const note = z.string().trim().max(500);
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a color such as #7ec1f0.");
const amount = z.number().int("Use whole numbers.").min(-MAX_AMOUNT).max(MAX_AMOUNT);
const price = z.number().int("Use whole numbers.").min(1, "Enter a price.").max(MAX_PRICE);
/** An English date. The app shows Nepali dates, which its library can convert up to April 2044. */
const date = z.iso
    .date("Use a date such as 2026-12-25.")
    .refine((value) => value >= "1970-01-01" && value <= "2043-12-31", "Use a date from 1970 to 2043.");

const accountFields = {
    name,
    color,
    type: z.enum(["cash", "bank", "wallet"]),
    currency: z.enum(["NPR", "USD"]),
    openingBalance: amount,
    openingDate: date,
    openingPrice: price.nullable(),
    archived: z.boolean(),
};

const personFields = {
    name,
    phone: z.string().trim().max(30),
    note,
    openingBalance: amount,
    openingDate: date,
    dueDate: date.nullable(),
    archived: z.boolean(),
};

const categoryFields = {
    name,
    kind: z.enum(["income", "expense"]),
    icon: z.string().regex(/^[a-z0-9-]{1,40}$/, "Use an icon name such as shopping-cart."),
    color,
    archived: z.boolean(),
};

const subscriptionFields = {
    name,
    color,
    currency: accountFields.currency,
    amount: amount.min(1, "Enter an amount."),
    accountId: id.nullable(),
    categoryId: id,
    cycleCount: z.number().int("Use whole numbers.").min(1, "Use 1 or more.").max(999),
    cycleUnit: z.enum(["day", "week", "month", "year"]),
    renewDate: date,
    remindDays: z.number().int("Use whole numbers.").min(0, "Use 0 or more.").max(365),
    alertDate: date,
    note,
    archived: z.boolean(),
};

const transactionFields = {
    type: z.enum(["income", "expense", "contra", "give", "take", "correction"]),
    date,
    accountId: id.nullable(),
    amount,
    toAccountId: id.nullable(),
    toAmount: amount.nullable(),
    charge: amount.min(0, "A charge can't be negative."),
    chargeFrom: z.enum(["account", "toAccount"]).nullable(),
    price: price.nullable(),
    personId: id.nullable(),
    categoryId: id.nullable(),
    subscriptionId: id.nullable(),
    note,
};

const changesOf = <T extends z.ZodRawShape>(fields: T) =>
    z
        .strictObject(fields)
        .partial()
        .refine((value) => Object.keys(value).length > 0, { message: "Send at least one field to change." });

/** `id` is optional. The app makes its own, so it can add things offline and safely send them twice. */
export const createAccountSchema = z.strictObject({
    id: id.optional(),
    ...accountFields,
    openingBalance: accountFields.openingBalance.default(0),
    openingPrice: accountFields.openingPrice.default(null),
    archived: accountFields.archived.default(false),
});

export const createPersonSchema = z.strictObject({
    id: id.optional(),
    ...personFields,
    phone: personFields.phone.default(""),
    note: personFields.note.default(""),
    openingBalance: personFields.openingBalance.default(0),
    dueDate: personFields.dueDate.default(null),
    archived: personFields.archived.default(false),
});

export const createCategorySchema = z.strictObject({
    id: id.optional(),
    ...categoryFields,
    archived: categoryFields.archived.default(false),
});

/** Without an `alertDate`, the reminder starts `remindDays` before the renewal. */
export const createSubscriptionSchema = z.strictObject({
    id: id.optional(),
    ...subscriptionFields,
    accountId: subscriptionFields.accountId.default(null),
    remindDays: subscriptionFields.remindDays.default(3),
    alertDate: subscriptionFields.alertDate.optional(),
    note: subscriptionFields.note.default(""),
    archived: subscriptionFields.archived.default(false),
});

export const createTransactionSchema = z.strictObject({
    id: id.optional(),
    ...transactionFields,
    accountId: transactionFields.accountId.default(null),
    toAccountId: transactionFields.toAccountId.default(null),
    toAmount: transactionFields.toAmount.default(null),
    charge: transactionFields.charge.default(0),
    chargeFrom: transactionFields.chargeFrom.default(null),
    price: transactionFields.price.default(null),
    personId: transactionFields.personId.default(null),
    categoryId: transactionFields.categoryId.default(null),
    subscriptionId: transactionFields.subscriptionId.default(null),
    note: transactionFields.note.default(""),
});

export const updateAccountSchema = changesOf(accountFields);
export const updatePersonSchema = changesOf(personFields);
/** Its kind is fixed: past transactions would no longer fit. */
export const updateCategorySchema = changesOf({
    name: categoryFields.name,
    icon: categoryFields.icon,
    color: categoryFields.color,
    archived: categoryFields.archived,
});
export const updateSubscriptionSchema = changesOf(subscriptionFields);
export const updateTransactionSchema = changesOf(transactionFields);

/** `after` is the revision the app already has. */
export const changesQuerySchema = z.object({
    after: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
});

/** Filters for the list of transactions. An unknown one is refused, so a typing mistake doesn't show everything. */
export const transactionQuerySchema = z.strictObject({
    type: transactionFields.type.optional(),
    /** Either side of a contra. */
    accountId: id.optional(),
    personId: id.optional(),
    categoryId: id.optional(),
    subscriptionId: id.optional(),
    from: date.optional(),
    to: date.optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
});

/** `alertBy` leaves out what does not need a reminder on that day yet, and what is cancelled. */
export const subscriptionQuerySchema = z.strictObject({ alertBy: date.optional() });

export type SubscriptionQuery = z.infer<typeof subscriptionQuerySchema>;
export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
export type TransactionQuery = z.infer<typeof transactionQuerySchema>;
export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type CreatePersonInput = z.infer<typeof createPersonSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
