import { useConfirmStore } from "@/stores/App/confirm.store";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";

/** Signs out, after sending waiting changes or asking whether they may be lost. */
export async function signOut(): Promise<void> {
  const store = useAuthenticatorStore();
  if (store.pending.length > 0) await useSyncStore().sync();

  const count = store.pending.length;
  const canLeave =
    count === 0 ||
    (await useConfirmStore().ask({
      title: "Sign out and lose changes?",
      text: `${count === 1 ? "1 change has" : `${count} changes have`} not reached the server yet. Signing out deletes ${count === 1 ? "it" : "them"}, including any account you just added.`,
      action: "Sign out",
    }));
  if (canLeave) await useAuthStore().logout();
}
