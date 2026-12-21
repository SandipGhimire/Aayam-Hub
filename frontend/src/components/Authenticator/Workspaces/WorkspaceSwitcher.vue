<script setup lang="ts">
import { ChevronDown, Settings2 } from "@lucide/vue";
import { computed } from "vue";
import { useRouter } from "vue-router";

import type { MenuItem } from "@/core/types/app/menu.type";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import WorkspaceDot from "./WorkspaceDot.vue";

const router = useRouter();
const store = useAuthenticatorStore();

const items = computed<MenuItem[]>(() => [
  ...store.workspaces.map(({ id, name, color }) => ({
    label: name,
    color,
    isChecked: id === store.activeWorkspace?.id,
    action: () => store.switchWorkspace(id),
  })),
  {
    label: "Manage workspaces",
    icon: Settings2,
    action: () => void router.push({ name: "authenticator.workspaces" }),
  },
]);
</script>

<template>
  <ActionMenu
    v-if="store.activeWorkspace"
    :label="`Workspace: ${store.activeWorkspace.name}. Switch workspace`"
    :items="items"
    align="left"
  >
    <span
      class="flex h-11 max-w-52 items-center gap-2.5 rounded-lg border border-line bg-panel px-3.5 text-sm font-medium text-paper"
    >
      <WorkspaceDot :color="store.activeWorkspace.color" />
      <span class="truncate">{{ store.activeWorkspace.name }}</span>
      <ChevronDown :size="16" class="shrink-0 text-ash" />
    </span>
  </ActionMenu>
</template>
