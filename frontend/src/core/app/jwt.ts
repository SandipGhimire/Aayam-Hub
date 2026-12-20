import { secureStore } from "@/core/native/storage";
import { isNative } from "@/core/native/platform";
import type { AuthSession } from "@/core/types/auth/auth.type";

const SESSION_KEY = "auth.session";

let accessToken: string | null = null;
let session: AuthSession | null = null;
/**
 * Whether the session outlives the app being closed. On the phone only once biometric sign-in is on. A
 * browser always keeps it, until the tab is closed.
 */
let isRemembered = !isNative;

export const getAccessToken = () => accessToken;
export const getSession = () => session;
export const isSessionRemembered = () => isRemembered;

/** Reads the session saved by an earlier run. */
export async function loadSession(): Promise<AuthSession | null> {
  const saved = await secureStore.get(SESSION_KEY);
  if (!saved) return null;
  session = JSON.parse(saved) as AuthSession;
  isRemembered = true;
  return session;
}

export async function setSession(next: AuthSession, newAccessToken: string): Promise<void> {
  session = next;
  accessToken = newAccessToken;
  if (isRemembered) await secureStore.set(SESSION_KEY, JSON.stringify(next));
}

/** Keeps the user but drops the tokens, which the server no longer accepts. */
export async function expireSession(): Promise<void> {
  if (!session) return;
  accessToken = null;
  session = { ...session, refreshToken: null };
  if (isRemembered) await secureStore.set(SESSION_KEY, JSON.stringify(session));
}

export async function rememberSession(): Promise<void> {
  if (!session) throw new Error("There is no session to save.");
  await secureStore.set(SESSION_KEY, JSON.stringify(session));
  isRemembered = true;
}

export async function forgetSession(): Promise<void> {
  await secureStore.remove(SESSION_KEY);
  isRemembered = !isNative;
}

export async function clearSession(): Promise<void> {
  session = null;
  accessToken = null;
  await forgetSession();
}
