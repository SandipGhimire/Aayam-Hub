import { App } from "@wefterjs/app";
import { onBack } from "@wefterjs/core";

import { isNative } from "@/core/native/platform";
import { useOverlayStore } from "@/stores/App/overlay.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

/** How long the app may be in the background before it locks. */
export const LOCK_AFTER_MS = 30_000;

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

  // Only `background` counts: `inactive` is also sent when a system prompt covers the app.
  let leftAt: number | null = null;
  App.onStateChange(({ state }) => {
    if (state === "background") {
      leftAt ??= Date.now();
    } else if (state === "active" && leftAt !== null) {
      if (Date.now() - leftAt >= LOCK_AFTER_MS) auth.lock();
      leftAt = null;
    }
  });
}
