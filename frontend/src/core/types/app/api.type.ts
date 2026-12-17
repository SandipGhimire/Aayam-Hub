/** Body of every successful reply. */
export interface ApiResponse<T> {
  message?: string;
  data: T;
}

/** Messages per field, sent with a 422. */
export type FieldErrors = Record<string, string[]>;
