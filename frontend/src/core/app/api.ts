import axios, { isAxiosError, type InternalAxiosRequestConfig } from "axios";

import { auth } from "@/core/app/endpoints";
import { clearSession, getAccessToken, getSession, setSession } from "@/core/app/jwt";
import type { ApiResponse } from "@/core/types/app/api.type";
import type { TokenPair } from "@/core/types/auth/auth.type";

/**
 * `VITE_API_URL` when set, otherwise `/api` on the dev server, which forwards it to the backend. Native
 * builds without the dev server need `VITE_API_URL`.
 */
const options = {
  baseURL: import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "") || "/api",
  timeout: 15_000,
};

/** For requests that need no sign-in. */
export const publicApi = axios.create(options);

/** For everything else: adds the access token and renews it when it has expired. */
export const api = axios.create(options);

let onSessionEnd = () => {};

/** Sets what happens when the server no longer accepts the session. */
export function setSessionEndHandler(handler: () => void): void {
  onSessionEnd = handler;
}

let pendingRefresh: Promise<void> | null = null;

/** Renews the tokens. Calls made meanwhile share one request. */
function refreshTokens(): Promise<void> {
  pendingRefresh ??= requestTokens().finally(() => (pendingRefresh = null));
  return pendingRefresh;
}

async function requestTokens(): Promise<void> {
  const used = getSession();
  if (!used) throw new Error("Please sign in.");
  // The user can sign out, or in again, while the request is running.
  const isCurrent = () => getSession()?.refreshToken === used.refreshToken;

  try {
    const { data } = await publicApi.post<ApiResponse<TokenPair>>(auth.refresh, { refreshToken: used.refreshToken });
    if (!isCurrent()) throw new Error("The session changed.");
    await setSession({ ...used, refreshToken: data.data.refreshToken }, data.data.accessToken);
  } catch (error) {
    // Only this reply ends a session. Being offline or a server error must not sign the user out.
    if (isAxiosError(error) && error.response?.status === 401 && isCurrent()) {
      await clearSession();
      onSessionEnd();
    }
    throw error;
  }
}

type RetriableRequest = InternalAxiosRequestConfig & { isRetry?: boolean };

api.interceptors.request.use(async (config) => {
  if (!getAccessToken()) await refreshTokens();
  config.headers.Authorization = `Bearer ${getAccessToken()}`;
  return config;
});

api.interceptors.response.use(undefined, async (error: unknown) => {
  if (!isAxiosError(error) || error.response?.status !== 401) throw error;
  const request = error.config as RetriableRequest | undefined;
  if (!request || request.isRetry) throw error;

  request.isRetry = true;
  // Another request may have renewed the token already.
  if (request.headers.Authorization === `Bearer ${getAccessToken()}`) await refreshTokens();
  return api(request);
});
