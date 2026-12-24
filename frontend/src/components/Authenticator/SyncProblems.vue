<script setup lang="ts">
import { computed } from "vue";

import SyncProblems from "@/components/Sync/SyncProblems.vue";
import type { Change } from "@/core/types/authenticator/authenticator.type";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";

const isOpen = defineModel<boolean>({ required: true });
const store = useAuthenticatorStore();
const sync = useSyncStore();

function describe(change: Change): string {
  const workspaceName = (id: string) => store.workspaces.find((item) => item.id === id)?.name ?? "a workspace";
  const accountName = (id: string) =>
    store.workspaces.flatMap((item) => store.accountsIn(item.id)).find((item) => item.id === id)?.name ?? "an account";

  switch (change.type) {
    case "workspace.add":
      return `Add workspace ${change.workspace.name}`;
    case "workspace.update":
      return `Change workspace ${workspaceName(change.workspaceId)}`;
    case "workspace.delete":
      return "Delete a workspace";
    case "account.add":
      return `Add ${change.account.name}`;
    case "account.update":
      return `Change ${accountName(change.accountId)}`;
    case "account.delete":
      return "Delete an account";
  }
}

const problems = computed(() => store.problems.map(({ id, change, error }) => ({ id, error, title: describe(change) })));
const find = (id: string) => store.problems.find((problem) => problem.id === id)!;
</script>

<template>
  <SyncProblems
    v-model="isOpen"
    :problems="problems"
    @retry="sync.retry(find($event))"
    @discard="sync.discard(find($event))"
  />
</template>
