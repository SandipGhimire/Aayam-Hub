<script setup lang="ts">
import { computed, ref } from "vue";

import BackToCodes from "@/components/Authenticator/BackToCodes.vue";
import LoadState from "@/components/Authenticator/LoadState.vue";
import BackupExport from "@/components/Authenticator/Transfer/BackupExport.vue";
import BackupImport from "@/components/Authenticator/Transfer/BackupImport.vue";
import GoogleExport from "@/components/Authenticator/Transfer/GoogleExport.vue";
import GoogleImport from "@/components/Authenticator/Transfer/GoogleImport.vue";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useTransferStore } from "@/stores/Authenticator/transfer.store";

const methods = [
  { id: "backup", label: "Backup file", importer: BackupImport, exporter: BackupExport },
  { id: "google", label: "Google Authenticator", importer: GoogleImport, exporter: GoogleExport },
];

const store = useAuthenticatorStore();

const methodId = ref(useTransferStore().scannedCode ? "google" : "backup");
const method = computed(() => methods.find(({ id }) => id === methodId.value)!);

const workspaces = computed(() => store.workspaces.map(({ id, name }) => ({ value: id, label: name })));
const workspaceId = computed({
  get: () => store.activeWorkspace?.id ?? "",
  set: (id) => store.switchWorkspace(id),
});
</script>

<template>
  <div class="space-y-6">
    <BackToCodes />
    <!-- Everything that holds secrets is inside `isReady`, so locking the app removes it. -->
    <template v-if="store.isReady && store.activeWorkspace">
      <SelectField v-model="workspaceId" label="Workspace" :options="workspaces" class="max-w-md" />

      <div role="group" aria-label="Method" class="flex gap-1 rounded-xl border border-line bg-panel p-1 sm:max-w-md">
        <button
          v-for="option in methods"
          :key="option.id"
          type="button"
          :aria-pressed="methodId === option.id"
          class="min-h-11 flex-1 rounded-lg px-3 text-sm font-medium transition-colors"
          :class="methodId === option.id ? 'bg-surface text-signal' : 'text-ash hover:text-paper'"
          @click="methodId = option.id"
        >
          {{ option.label }}
        </button>
      </div>

      <Panel title="Import">
        <div class="p-4"><component :is="method.importer" :workspace="store.activeWorkspace" /></div>
      </Panel>
      <Panel title="Export">
        <!-- Starts over for another workspace, with all of its accounts selected. -->
        <div class="p-4">
          <component :is="method.exporter" :key="store.activeWorkspace.id" :accounts="store.accounts" />
        </div>
      </Panel>
    </template>
    <LoadState v-else />
  </div>
</template>
