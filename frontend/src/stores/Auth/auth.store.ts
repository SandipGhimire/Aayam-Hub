import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { api, publicApi, setSessionEndHandler } from "@/core/app/api";
import { APP_CONFIG } from "@/core/app/config";
import { auth } from "@/core/app/endpoints";
import {
  clearSession,
  expireSession,
  forgetSession,
  getSession,
  isSessionRemembered,
  loadSession,
  rememberSession,
  setSession,
} from "@/core/app/jwt";
import { isBiometricAvailable, requestBiometric } from "@/core/native/security";
import { isNative } from "@/core/native/platform";
import type { ApiResponse } from "@/core/types/app/api.type";
import type { AuthUser, LoginInput, LoginResult } from "@/core/types/auth/auth.type";

/**
 * The signed-in user and the lock.
 *
 * On the phone the session is saved only after biometric sign-in is turned on. Every start then begins
 * locked, and the fingerprint opens the app without a password, also when offline.
 */
export const useAuthStore = defineStore("auth", () => {
  const user = ref<AuthUser | null>(null);
  const isLocked = ref(false);
  const isBiometricOn = ref(false);
  /** Set after a password login on a phone that could use biometrics from now on. */
  const shouldOfferBiometric = ref(false);
  /** Why the user has to sign in again. */
  const notice = ref("");

  /** The server ended the session, but the phone's saved codes can still be used. */
  const needsSignIn = ref(false);

  const isSignedIn = computed(() => user.value !== null);

  function reset(message = ""): void {
    user.value = null;
    isLocked.value = false;
    isBiometricOn.value = false;
    shouldOfferBiometric.value = false;
    needsSignIn.value = false;
    notice.value = message;
  }

  setSessionEndHandler(async () => {
    // Being signed out must not take away the codes on the phone, for example while travelling.
    if (isNative && isBiometricOn.value) {
      needsSignIn.value = true;
      await expireSession();
    } else {
      await clearSession();
      reset("Your session has ended. Please sign in again.");
    }
  });

  /** Loads the saved session at start. */
  async function restore(): Promise<void> {
    try {
      const saved = await loadSession();
      if (!saved) return;
      user.value = saved.user;
      needsSignIn.value = saved.refreshToken === null;
      isBiometricOn.value = isNative;
      isLocked.value = isNative;
      if (!isNative) void checkSession();
    } catch (error) {
      console.warn(`[${APP_CONFIG.name}] Could not read the saved session`, error);
    }
  }

  /** Finds out early if the server ended the session. Being offline changes nothing. */
  async function checkSession(): Promise<void> {
    try {
      await api.get(auth.me);
    } catch {
      // A rejected session is handled by `setSessionEndHandler`.
    }
  }

  function revoke(refreshToken: string): void {
    publicApi.post(auth.logout, { refreshToken }).catch(() => {
      // Offline: the token stays valid on the server until it expires, but this device no longer has it.
    });
  }

  async function login(input: LoginInput): Promise<void> {
    const previous = getSession();
    const { data } = await publicApi.post<ApiResponse<LoginResult>>(auth.login, input);
    const { accessToken, refreshToken, user: signedIn } = data.data;

    await setSession({ refreshToken, user: signedIn }, accessToken);
    if (previous?.refreshToken) revoke(previous.refreshToken);

    user.value = signedIn;
    notice.value = "";
    needsSignIn.value = false;
    isLocked.value = false;
    shouldOfferBiometric.value = !isBiometricOn.value && (await isBiometricAvailable());
  }

  function lock(): void {
    if (isSignedIn.value && isBiometricOn.value) isLocked.value = true;
  }

  /** Returns `false` when the prompt was cancelled or failed. */
  async function unlock(): Promise<boolean> {
    if (!(await requestBiometric(`Unlock ${APP_CONFIG.name}`))) return false;
    isLocked.value = false;
    void checkSession();
    return true;
  }

  /** Returns `false` when the prompt was cancelled or failed. */
  async function turnOnBiometric(): Promise<boolean> {
    if (!(await requestBiometric("Turn on biometric sign-in"))) return false;
    await rememberSession();
    isBiometricOn.value = isSessionRemembered();
    shouldOfferBiometric.value = false;
    return true;
  }

  async function turnOffBiometric(): Promise<void> {
    await forgetSession();
    isBiometricOn.value = false;
  }

  async function logout(): Promise<void> {
    const session = getSession();
    if (session?.refreshToken) revoke(session.refreshToken);
    try {
      await clearSession();
    } finally {
      reset();
    }
  }

  return {
    user,
    isSignedIn,
    isLocked,
    isBiometricOn,
    shouldOfferBiometric,
    needsSignIn,
    notice,
    restore,
    login,
    lock,
    unlock,
    turnOnBiometric,
    turnOffBiometric,
    logout,
  };
});
