import axios from "axios";

/**
 * Shared HTTP client. Uses `VITE_API_URL` when set, otherwise `/api` on the dev server, which forwards it to
 * the backend. Native builds without the dev server need `VITE_API_URL`.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "") || "/api",
  timeout: 15_000,
});
