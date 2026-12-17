import { isAxiosError } from "axios";
import type { FieldErrors } from "@/core/types/app/api.type";

interface ErrorBody {
  message?: string;
  errors?: FieldErrors;
}

const bodyOf = (error: unknown) => (isAxiosError<ErrorBody>(error) ? error.response?.data : undefined);

/** A message for the user, whatever went wrong. */
export function errorMessage(error: unknown): string {
  const message = bodyOf(error)?.message;
  if (message) return message;
  if (isAxiosError(error)) {
    return error.response && error.response.status < 500
      ? "The request failed. Please try again."
      : "Can't reach the server. Check your connection and try again.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** Messages per field, empty unless the server rejected the input. */
export const fieldErrors = (error: unknown): FieldErrors => bodyOf(error)?.errors ?? {};
