import { watch } from "vue";
import type { Router } from "vue-router";

import { initNotifications } from "@/core/native/notifications";
import { useAuthStore } from "@/stores/Auth/auth.store";

/** Registers push and local notification channels whenever the user is signed in. */
export function setupNotifications(router: Router): void {
  const auth = useAuthStore();
  watch(
    () => auth.isSignedIn,
    (signedIn) => {
      if (signedIn) void initNotifications(router);
    },
    { immediate: true },
  );
}
