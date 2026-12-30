import { unregisterNotifications } from "@/core/native/notifications";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";

/** Signs out, after sending waiting changes or asking whether they may be lost. */
export async function signOut(): Promise<void> {
  const codes = useAuthenticatorStore();
  const money = useMoneyStore();
  await Promise.all([
    codes.pending.length > 0 && useSyncStore().sync(),
    money.pending.length > 0 && useMoneySyncStore().sync(),
  ]);

  const count = codes.pending.length + money.pending.length;
  const canLeave =
    count === 0 ||
    (await useConfirmStore().ask({
      title: "Sign out and lose changes?",
      text: `${count === 1 ? "1 change has" : `${count} changes have`} not reached the server yet. Signing out deletes ${count === 1 ? "it" : "them"}, including anything you just added.`,
      action: "Sign out",
    }));
  if (canLeave) {
    await unregisterNotifications();
    await useAuthStore().logout();
  }
}
