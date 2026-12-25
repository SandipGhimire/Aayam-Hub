import { watch } from "vue";
import type { Router } from "vue-router";
import { APP_CONFIG } from "@/core/app/config";
import { useAuthStore } from "@/stores/Auth/auth.store";

export function setupRouter(router: Router): void {
  const auth = useAuthStore();

  router.beforeEach((to) => {
    if (to.meta.requireAuth && !auth.isSignedIn) return { name: "login" };
    if (to.meta.onlyGuest && auth.isSignedIn) return { name: "home" };
  });

  router.afterEach((to) => {
    document.title = to.meta.title ? `${to.meta.title} | ${APP_CONFIG.name}` : APP_CONFIG.name;
  });

  // Signing in or out moves the user on. `replace` keeps the back button from returning to the old page.
  watch(
    () => auth.isSignedIn,
    (isSignedIn) => {
      const { meta } = router.currentRoute.value;
      if (isSignedIn ? meta.onlyGuest : meta.requireAuth) void router.replace({ name: isSignedIn ? "home" : "login" });
    },
  );
}
