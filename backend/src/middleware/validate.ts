import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { HttpError, type FieldErrors } from "../utils/httpError.ts";

/** Checks the body against `schema` and replaces it with the parsed result. */
export function validate(schema: ZodType): RequestHandler {
    return (req, _res, next) => {
        const result = schema.safeParse(req.body ?? {});
        if (!result.success) {
            const errors: FieldErrors = {};
            for (const issue of result.error.issues) {
                (errors[issue.path.join(".") || "body"] ??= []).push(issue.message);
            }
            throw new HttpError(422, "Check the highlighted fields.", errors);
        }
        req.body = result.data;
        next();
    };
}
