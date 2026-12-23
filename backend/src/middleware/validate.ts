import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { HttpError, type FieldErrors } from "../utils/httpError.ts";

/** Checks `input` against `schema` and gives back the parsed result. */
export function parse<T>(schema: ZodType<T>, input: unknown, message = "Check the highlighted fields."): T {
    const result = schema.safeParse(input);
    if (result.success) return result.data;
    const errors: FieldErrors = {};
    for (const issue of result.error.issues) {
        (errors[issue.path.join(".") || "body"] ??= []).push(issue.message);
    }
    throw new HttpError(422, message, errors);
}

/** Checks the body against `schema` and replaces it with the parsed result. */
export function validate(schema: ZodType): RequestHandler {
    return (req, _res, next) => {
        req.body = parse(schema, req.body ?? {});
        next();
    };
}
