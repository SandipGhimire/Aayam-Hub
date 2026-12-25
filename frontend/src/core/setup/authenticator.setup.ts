import { watch } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { deleteVault } from "@/core/lib/vault";
import { onOnline } from "@/core/native/device";
import { isNative } from "@/core/native/platform";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";

/** Connects the authenticator to signing in, locking and the network. */
export function setupAuthenticator(): void {
  const auth = useAuthStore();
  const store = useAuthenticatorStore();
  const sync = useSyncStore();

  // Secrets are in memory only while the app is open and unlocked.
  watch(
    () => (auth.isLocked ? null : (auth.user?.id ?? null)),
    async (userId) => {
      sync.stop();
      store.clear();
      if (!userId) return;
      await store.load(userId);
      await sync.sync();
    },
    { flush: "sync" },
  );

  watch(
    () => auth.needsSignIn,
    (needsSignIn) => {
      if (!needsSignIn) void sync.sync();
    },
  );

  watch(
    () => auth.isBiometricOn,
    (isOn) => {
      if (isOn) return void store.save();
      deleteVault().catch((error) => console.error(`[${APP_CONFIG.name}] Could not delete the vault`, error));
    },
  );

  watch(
    () => store.revision,
    () => sync.schedule(),
  );

  onOnline(() => void sync.sync());

  if (!isNative) {
    // A browser keeps changes in memory only.
    window.addEventListener("beforeunload", (event) => {
      if (store.pending.length > 0) event.preventDefault();
    });
  }
}
