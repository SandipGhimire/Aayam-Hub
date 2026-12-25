import { Biometric } from "@wefterjs/biometric";

import { APP_CONFIG } from "@/core/app/config";
import { isNative } from "./platform";

// ---- Auto-lock

/** The app's resume event can arrive shortly after the system screen has answered. */
const GRACE_MS = 1000;

let openScreens = 0;

/** Whether a system screen the app opened itself, such as a file picker, may be covering it. */
export const isAutoLockPaused = () => openScreens > 0;

/** Runs `task`, which opens a system screen, without that counting as leaving the app. */
export async function withoutAutoLock<T>(task: () => Promise<T>): Promise<T> {
  openScreens++;
  try {
    return await task();
  } finally {
    setTimeout(() => openScreens--, GRACE_MS);
  }
}

/** Longer than any normal pause between two heartbeats of a visible page. */
const FROZEN_MS = 5_000;

export interface Absence {
  /** How long the app was away, in milliseconds. */
  duration: number;
  /** Whether another app or the home screen was in front, and not only a system prompt. */
  wasInBackground: boolean;
}

/**
 * Measures how long the app was away.
 *
 * Android freezes the page as soon as the user leaves, and delivers "you are in the background" only when they
 * return. So the time an event arrives says nothing. The last heartbeat before the freeze does.
 */
export function createAwayTimer(now: () => number = Date.now) {
  let lastSeen = now();
  let leftAt: number | null = null;
  let wasInBackground = false;

  function leave(inBackground = false): void {
    leftAt ??= lastSeen;
    wasInBackground ||= inBackground;
  }

  /** Ends an absence and describes it. `null` when the app was not away. */
  function comeBack(): Absence | null {
    const absence = leftAt === null ? null : { duration: now() - leftAt, wasInBackground };
    leftAt = null;
    wasInBackground = false;
    lastSeen = now();
    return absence;
  }

  /** Call every second while the page is visible. Notices a freeze that no event has reported yet. */
  function heartbeat(): Absence | null {
    if (leftAt !== null) return null;
    if (now() - lastSeen > FROZEN_MS) {
      leave();
      return comeBack();
    }
    lastSeen = now();
    return null;
  }

  return { leave, comeBack, heartbeat };
}

// ---- Fingerprint, face or phone PIN

/** Whether this device can check who is holding it. The device PIN counts too. */
export async function isBiometricAvailable(): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await Biometric.isAvailable({ allowDeviceCredential: true })).available;
  } catch (error) {
    console.warn(`[${APP_CONFIG.name}] Could not check for biometrics`, error);
    return false;
  }
}

/** Shows the system prompt. Resolves to `false` when it is cancelled or fails. */
export async function requestBiometric(title: string, subtitle?: string): Promise<boolean> {
  if (!isNative) return false;
  try {
    const { success } = await withoutAutoLock(() =>
      Biometric.authenticate({ title, subtitle, allowDeviceCredential: true }),
    );
    return success;
  } catch {
    return false;
  }
}

/** Asks who is holding the phone before something sensitive. Always `true` where that can't be checked. */
export async function confirmIdentity(title: string): Promise<boolean> {
  return !(await isBiometricAvailable()) || requestBiometric(title);
}
