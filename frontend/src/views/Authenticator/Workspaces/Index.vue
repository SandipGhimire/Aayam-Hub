<script setup lang="ts">
import { Pencil, Plus, Trash2 } from "@lucide/vue";
import { ref, shallowRef } from "vue";

import BackToCodes from "@/components/Authenticator/BackToCodes.vue";
import LoadState from "@/components/Authenticator/LoadState.vue";
import WorkspaceDot from "@/components/Authenticator/Workspaces/WorkspaceDot.vue";
import WorkspaceForm from "@/components/Authenticator/Workspaces/WorkspaceForm.vue";
import { confirmIdentity } from "@/core/native/security";
import type { MenuItem } from "@/core/types/app/menu.type";
import type { Workspace } from "@/core/types/authenticator/authenticator.type";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useRefresh } from "@/stores/App/refresh.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";

const store = useAuthenticatorStore();
useRefresh(useSyncStore().refresh);
const confirm = useConfirmStore();

const isFormOpen = ref(false);
const edited = shallowRef<Workspace | null>(null);

const countText = (count: number) => (count === 1 ? "1 account" : `${count} accounts`);

function openForm(workspace: Workspace | null): void {
  edited.value = workspace;
  isFormOpen.value = true;
}

async function remove({ id, name }: Workspace): Promise<void> {
  const count = store.accountsIn(id).length;
  const isSure = await confirm.ask({
    title: `Delete ${name}?`,
    text:
      count === 0
        ? "This workspace has no accounts."
        : `This also deletes its ${countText(count)}. You will no longer get codes for ${count === 1 ? "it" : "them"}.`,
    action: "Delete workspace",
  });
  if (isSure && (await confirmIdentity(`Delete ${name}`))) await store.deleteWorkspace(id);
}

const actionsFor = (workspace: Workspace): MenuItem[] => [
  { label: "Edit", icon: Pencil, action: () => openForm(workspace) },
  {
    label: "Delete",
    icon: Trash2,
    isDanger: true,
    isDisabled: store.workspaces.length < 2,
    action: () => void remove(workspace),
  },
];
</script>

<template>
  <div class="space-y-4">
    <BackToCodes />
    <template v-if="store.isReady">
      <Panel>
        <div v-for="workspace in store.workspaces" :key="workspace.id" class="flex items-center gap-4 py-3 pr-2 pl-4">
          <WorkspaceDot :color="workspace.color" />
          <div class="min-w-0 flex-1">
            <h2 class="truncate font-medium">{{ workspace.name }}</h2>
            <p class="text-sm text-ash">{{ countText(store.accountsIn(workspace.id).length) }}</p>
          </div>
          <ActionMenu :label="`Actions for ${workspace.name}`" :items="actionsFor(workspace)" />
        </div>
      </Panel>
      <p v-if="store.workspaces.length < 2" class="text-sm text-ash">The last workspace can't be deleted.</p>
      <AppButton class="w-full sm:w-auto" @click="openForm(null)">
        <Plus :size="18" />
        Add workspace
      </AppButton>
      <WorkspaceForm v-model="isFormOpen" :workspace="edited" />
    </template>
    <LoadState v-else />
  </div>
</template>
