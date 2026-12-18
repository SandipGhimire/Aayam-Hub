/** Messages per field, such as `{ username: ["Enter your username."] }`. */
export type FieldErrors = Record<string, string[]>;

/** An error whose message is safe to send to the client. */
export class HttpError extends Error {
    readonly status: number;
    readonly errors: FieldErrors;

    constructor(status: number, message: string, errors: FieldErrors = {}) {
        super(message);
        this.name = "HttpError";
        this.status = status;
        this.errors = errors;
    }
}
