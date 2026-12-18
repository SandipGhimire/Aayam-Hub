import type { Response } from "express";

/** Sends the success format every endpoint uses: `{ message, data }`. */
export function sendData(res: Response, data: unknown, message = "OK", status = 200): void {
    res.status(status).json({ message, data });
}
