<script setup lang="ts">
import { watch } from "vue";

import type { Change } from "@/core/types/authenticator/authenticator.type";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";

const isOpen = defineModel<boolean>({ required: true });
const store = useAuthenticatorStore();
const sync = useSyncStore();

watch(
  () => store.problems.length,
  (count) => {
    if (count === 0) isOpen.value = false;
  },
);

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
</script>

<!-- Changes the server refused. Everything else keeps syncing. -->
<template>
  <Modal v-model="isOpen" title="Not saved on the server">
    <p class="mt-2 text-sm leading-relaxed text-ash">
      The server refused these changes, so they are only on this device. Discarding one undoes it.
    </p>
    <ul class="mt-4 divide-y divide-line">
      <li v-for="problem in store.problems" :key="problem.id" class="py-4">
        <p class="font-medium break-words">{{ describe(problem.change) }}</p>
        <p class="mt-0.5 text-sm text-danger">{{ problem.error }}</p>
        <div class="mt-3 flex gap-2">
          <AppButton variant="secondary" @click="sync.retry(problem)">Try again</AppButton>
          <AppButton variant="danger" @click="sync.discard(problem)">Discard</AppButton>
        </div>
      </li>
    </ul>
  </Modal>
</template>
