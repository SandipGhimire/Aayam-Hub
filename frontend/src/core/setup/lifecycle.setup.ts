import { App } from "@wefterjs/app";
import { onBack } from "@wefterjs/core";

import { type Absence, createAwayTimer, isAutoLockPaused } from "@/core/native/security";
import { isNative } from "@/core/native/platform";
import { useOverlayStore } from "@/stores/App/overlay.store";
import { useSettingsStore } from "@/stores/App/settings.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

/** Longest a file picker or another system screen the app opened may keep it unlocked. */
const SYSTEM_SCREEN_LIMIT_MS = 120_000;

/** Listens for Escape, the back button, and the app leaving and returning. */
export function setupLifecycle(): void {
  const auth = useAuthStore();
  const overlays = useOverlayStore();

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !auth.isLocked) overlays.closeTop();
  });

  if (!isNative) return;

  onBack(async () => {
    // Behind the lock screen, back must not move through the pages.
    if (auth.isLocked) {
      await App.minimizeApp();
      return true;
    }
    return overlays.closeTop();
  });

  setupAutoLock();
}

function setupAutoLock(): void {
  const auth = useAuthStore();
  const settings = useSettingsStore();
  const timer = createAwayTimer();

  function lockAfter(absence: Absence | null): void {
    if (!absence) return;
    const limit = isAutoLockPaused()
      ? Math.max(settings.lockAfterMs, SYSTEM_SCREEN_LIMIT_MS)
      : settings.lockAfterMs;
    // With "at once", a system prompt that only covers the app must not lock it.
    if (absence.duration >= limit && (limit > 0 || absence.wasInBackground)) auth.lock();
  }

  App.onStateChange(({ state }) => {
    if (state === "active") lockAfter(timer.comeBack());
    else timer.leave(state === "background");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) timer.leave();
    else lockAfter(timer.comeBack());
  });
  setInterval(() => {
    if (!document.hidden) lockAfter(timer.heartbeat());
  }, 1000);
}
