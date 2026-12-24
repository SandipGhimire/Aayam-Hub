import { isAxiosError } from "axios";
import { defineStore } from "pinia";

import { api } from "@/core/app/api";
import { money as endpoints } from "@/core/app/endpoints";
import { targetOf } from "@/core/lib/moneyData";
import type { ApiResponse } from "@/core/types/app/api.type";
import type { MoneyChange, MoneyChanges, MoneyRow, PendingMoneyChange } from "@/core/types/money/money.type";
import { errorMessage } from "@/core/utils/error.util";
import { createSync, isTemporary } from "@/stores/Sync/createSync";
import { useMoneyStore } from "./money.store";

/** Sends a change, and returns what the server's lists look like after it. */
async function request(change: MoneyChange): Promise<Partial<MoneyChanges>> {
  const { kind } = change;
  if (change.type === "remove") {
    await api.delete(endpoints.item(kind, change.id));
    return { deleted: [change.id] };
  }
  if (change.type === "update") {
    const { data } = await api.patch<ApiResponse<MoneyRow>>(endpoints.item(kind, change.id), change.changes);
    return { [kind]: [data.data] };
  }
  // The server sets the date itself and refuses fields it does not know.
  const { createdAt: _, ...row } = change.row;
  const { data } = await api.post<ApiResponse<MoneyRow>>(endpoints.list(kind), row);
  return { [kind]: [data.data] };
}

/** Sends waiting changes, then fetches what changed on the server since the last time. */
export const useMoneySyncStore = defineStore("moneySync", () => {
  const store = useMoneyStore();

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
      const params = { after: store.serverRevision };
      const { data } = await api.get<ApiResponse<MoneyChanges>>(endpoints.all, { params });
      if (isCurrent()) await store.receive(data.data);
    },
  });

  async function send({ id, change }: PendingMoneyChange, isCurrent: () => boolean): Promise<void> {
    let changes: Partial<MoneyChanges>;
    try {
      changes = await request(change);
    } catch (error) {
      if (isTemporary(error)) throw error;
      if (!isCurrent()) return;
      const status = isAxiosError(error) ? error.response?.status : undefined;
      // Deleted elsewhere, so there is nothing left to add, change or delete.
      const isGone = status === 410 || (status === 404 && change.type !== "add");
      if (isGone) await store.settle(id, { deleted: [targetOf(change)] });
      else await store.mark(id, errorMessage(error));
      return;
    }
    if (isCurrent()) await store.settle(id, changes);
  }

  async function retry({ id }: PendingMoneyChange): Promise<void> {
    await store.mark(id);
    await engine.sync();
  }

  /** Gives up a refused change, which undoes it on this device. */
  async function discard({ id }: PendingMoneyChange): Promise<void> {
    await store.settle(id);
    await engine.sync();
  }

  return { ...engine, retry, discard };
});
