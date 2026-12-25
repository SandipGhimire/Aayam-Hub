import { watch } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { deleteMoneyVault } from "@/core/lib/moneyVault";
import { onOnline } from "@/core/native/device";
import { isNative } from "@/core/native/platform";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";

/** Connects Money to signing in, unlocking and the network. */
export function setupMoney(): void {
  const auth = useAuthStore();
  const store = useMoneyStore();
  const sync = useMoneySyncStore();

  /*
   * Locking hides the page but keeps what is on it, unlike in the Authenticator. Otherwise a half-typed entry
   * would be gone after looking up a price in the bank's app.
   */
  watch(
    () => [auth.user?.id ?? null, auth.isLocked] as const,
    async ([userId, isLocked]) => {
      if (userId !== store.userId) {
        sync.stop();
        store.clear();
      }
      if (isLocked) store.areAmountsHidden = true;
      if (!userId || isLocked) return;
      await store.open(userId);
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
      deleteMoneyVault().catch((error) => console.error(`[${APP_CONFIG.name}] Could not delete Money's vault`, error));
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
