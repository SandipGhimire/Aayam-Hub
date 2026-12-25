import type { Router } from "vue-router";
import { hideSplash, isNativeBridgeAvailable } from "@wefterjs/core";
import { APP_CONFIG } from "@/core/app/config";

/** Hides the native splash once the first route has painted. Does nothing in a browser. */
export async function hideSplashWhenReady(router: Router): Promise<void> {
  if (!isNativeBridgeAvailable()) return;
  await router.isReady();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  try {
    await hideSplash();
  } catch (error) {
    console.warn(`[${APP_CONFIG.name}] Could not hide the splash screen`, error);
  }
}
