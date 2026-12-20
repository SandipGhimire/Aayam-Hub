import { isAxiosError } from "axios";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { api } from "@/core/app/api";
import { authenticator as endpoints } from "@/core/app/endpoints";
import type { ApiResponse } from "@/core/types/app/api.type";
import type { AuthenticatorData, Change, PendingChange } from "@/core/types/authenticator/authenticator.type";
import { errorMessage, fieldErrors } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useAuthenticatorStore } from "./authenticator.store";

const AFTER_CHANGE_MS = 2_000;
const RETRY_MS = [5_000, 30_000, 300_000];

export type SyncStatus = "synced" | "syncing" | "waiting" | "offline" | "problem" | "signIn";

function request(change: Change): Promise<unknown> {
  switch (change.type) {
    // The server sets the date itself and refuses fields it does not know.
    case "workspace.add": {
      const { createdAt: _, ...workspace } = change.workspace;
      return api.post(endpoints.workspaces, workspace);
    }
    case "workspace.update":
      return api.patch(endpoints.workspace(change.workspaceId), change.changes);
    case "workspace.delete":
      return api.delete(endpoints.workspace(change.workspaceId));
    case "account.add": {
      const { createdAt: _, ...account } = change.account;
      return api.post(endpoints.accounts, account);
    }
    case "account.update":
      return api.patch(endpoints.account(change.accountId), change.changes);
    case "account.delete":
      return api.delete(endpoints.account(change.accountId));
  }
}

const download = async () => (await api.get<ApiResponse<AuthenticatorData>>(endpoints.all)).data.data;

/** No answer, an ended session, too many requests or a server fault. The change itself is fine. */
function isTemporary(error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status === undefined || status === 401 || status === 408 || status === 429 || status >= 500;
}

/** Sends waiting changes, then downloads the lists. Codes and edits never wait for it. */
export const useSyncStore = defineStore("sync", () => {
  const auth = useAuthStore();
  const store = useAuthenticatorStore();
  const toast = useToastStore();

  const isSyncing = ref(false);
  /** Why the last sync stopped. */
  const failure = ref("");

  let running: Promise<void> | null = null;
  let shouldRepeat = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Goes up when the lists are cleared, so that a sync still running stops touching them. */
  let session = 0;

  const status = computed<SyncStatus>(() => {
    if (auth.needsSignIn) return "signIn";
    if (isSyncing.value) return "syncing";
    if (store.problems.length > 0) return "problem";
    if (failure.value) return "offline";
    return store.pending.length > 0 ? "waiting" : "synced";
  });

  /** Syncs now. A call during a sync starts another one after it. */
  function sync(): Promise<void> {
    if (running) {
      shouldRepeat = true;
      return running;
    }
    clearTimeout(timer);
    running = run().finally(() => {
      running = null;
      if (!shouldRepeat) return;
      shouldRepeat = false;
      void sync();
    });
    return running;
  }

  /** Syncs because the user asked for it, so a failure is reported. */
  async function refresh(): Promise<void> {
    await sync();
    if (failure.value) toast.show(failure.value);
  }

  function schedule(delay = AFTER_CHANGE_MS): void {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  }

  /** Stops touching the lists: the app was locked or the user signed out. */
  function stop(): void {
    session++;
    clearTimeout(timer);
    isSyncing.value = false;
    failure.value = "";
    failures = 0;
  }

  async function run(): Promise<void> {
    if (!store.userId || auth.needsSignIn) return;
    const started = session;
    const isCurrent = () => session === started;

    isSyncing.value = true;
    try {
      for (let next = store.nextPending(); next; next = store.nextPending()) {
        await send(next, isCurrent);
        if (!isCurrent()) return;
      }
      const lists = await download();
      if (!isCurrent()) return;
      await store.replace(lists);
      failure.value = "";
      failures = 0;
    } catch (error) {
      if (!isCurrent()) return;
      failure.value = errorMessage(error);
      if (!auth.needsSignIn) schedule(RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
    } finally {
      if (isCurrent()) isSyncing.value = false;
    }
  }

  /** Sends one change and decides what its reply means. Throws when the sync should stop and try later. */
  async function send({ id, change }: PendingChange, isCurrent: () => boolean): Promise<void> {
    try {
      await request(change);
    } catch (error) {
      if (isTemporary(error)) throw error;
      const replacement = await afterRefusal(change, error);
      if (!isCurrent()) return;
      if (replacement) await store.amend(id, replacement);
      else await store.settle(id);
      return;
    }
    if (isCurrent()) await store.settle(id);
  }

  /** What to do with a refused change: `null` drops it, otherwise it is replaced. */
  async function afterRefusal(change: Change, error: unknown): Promise<Omit<PendingChange, "id"> | null> {
    const status = isAxiosError(error) ? error.response?.status : undefined;
    const isAddition = change.type === "account.add" || change.type === "workspace.add";
    // Deleted elsewhere.
    if (status === 404 && !isAddition) return null;
    // It is the last workspace. The download brings it back.
    if (status === 409 && change.type === "workspace.delete") return null;

    if (fieldErrors(error).workspaceId) {
      if (change.type === "account.add") {
        // The workspace was deleted elsewhere. The secret must not be lost, so it goes into the first one.
        const workspaceId = (await download()).workspaces[0]?.id;
        if (workspaceId && workspaceId !== change.account.workspaceId) {
          return { change: { ...change, account: { ...change.account, workspaceId } } };
        }
      } else if (change.type === "account.update") {
        const { workspaceId: _, ...changes } = change.changes;
        return Object.keys(changes).length > 0 ? { change: { ...change, changes } } : null;
      }
    }
    return { change, error: errorMessage(error) };
  }

  async function retry({ id, change }: PendingChange): Promise<void> {
    await store.amend(id, { change });
    await sync();
  }

  /** Gives up a refused change. The next download undoes it on this device. */
  async function discard({ id }: PendingChange): Promise<void> {
    await store.settle(id);
    await sync();
  }

  return { status, failure, sync, refresh, schedule, stop, retry, discard };
});
