import axios from "axios";
import { onMounted, onUnmounted, ref } from "vue";

/** Tracks browser online/offline state and optionally runs a callback when reconnected. */
export function useOnlineStatus(onReconnect?: () => void) {
  const isOnline = ref(typeof navigator !== "undefined" ? navigator.onLine : true);

  function handleOnline(): void {
    isOnline.value = true;
    onReconnect?.();
  }

  function handleOffline(): void {
    isOnline.value = false;
  }

  onMounted(() => {
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
  });

  onUnmounted(() => {
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
  });

  return { isOnline };
}

/** True when an error happened because the device or API could not be reached. */
export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (axios.isAxiosError(error)) {
    return !error.response || error.code === "ERR_NETWORK" || error.code === "ECONNABORTED";
  }
  return false;
}
