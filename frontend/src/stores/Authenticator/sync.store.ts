import { isAxiosError } from "axios";
import { defineStore } from "pinia";

import { api } from "@/core/app/api";
import { authenticator as endpoints } from "@/core/app/endpoints";
import type { ApiResponse } from "@/core/types/app/api.type";
import type { AuthenticatorData, Change, PendingChange } from "@/core/types/authenticator/authenticator.type";
import { errorMessage, fieldErrors } from "@/core/utils/error.util";
import { createSync, isTemporary } from "@/stores/Sync/createSync";
import { useAuthenticatorStore } from "./authenticator.store";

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

/** Sends waiting changes, then downloads the lists. Codes and edits never wait for it. */
export const useSyncStore = defineStore("sync", () => {
  const store = useAuthenticatorStore();

  const engine = createSync({
    canSync: () => store.userId !== null,
    pendingCount: () => store.pending.length,
    problemCount: () => store.problems.length,
    async sendNext(isCurrent) {
      const next = store.nextPending();
      if (next) await send(next, isCurrent);
      return next !== undefined;
    },
    async download(isCurrent) {
      const lists = await download();
      if (isCurrent()) await store.replace(lists);
    },
  });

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
    await engine.sync();
  }

  /** Gives up a refused change. The next download undoes it on this device. */
  async function discard({ id }: PendingChange): Promise<void> {
    await store.settle(id);
    await engine.sync();
  }

  return { ...engine, retry, discard };
});
