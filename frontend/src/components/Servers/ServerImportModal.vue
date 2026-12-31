<script setup lang="ts">
import { Check, Download, KeyRound, Server } from "@lucide/vue";
import { computed, reactive, ref, watch } from "vue";

import type { DiscoveredServer } from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useServersStore } from "@/stores/Servers/servers.store";

const isOpen = defineModel<boolean>({ required: true });
const emit = defineEmits<{ manual: [] }>();

const store = useServersStore();
const toast = useToastStore();

const form = reactive({
  panelUrl: "",
  apiToken: "",
  groupName: "",
});

const step = ref<"connect" | "select">("connect");
const isBusy = ref(false);
const error = ref("");
const discovered = ref<DiscoveredServer[]>([]);
const selectedIds = ref<Set<string>>(new Set());

watch(isOpen, (open) => {
  if (!open) return;
  step.value = "connect";
  error.value = "";
  form.groupName = "";
  discovered.value = [];
  selectedIds.value = new Set();
});

const availableCount = computed(() => discovered.value.filter((item) => !item.alreadyImported).length);
const selectedCount = computed(() => selectedIds.value.size);

async function discover(): Promise<void> {
  error.value = "";
  isBusy.value = true;
  try {
    const list = await store.discoverServers({
      panelUrl: form.panelUrl.trim(),
      apiToken: form.apiToken.trim(),
    });
    discovered.value = list;
    selectedIds.value = new Set(list.filter((item) => !item.alreadyImported).map((item) => item.serverId));
    step.value = "select";
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    isBusy.value = false;
  }
}

function toggle(serverId: string, disabled: boolean): void {
  if (disabled) return;
  const next = new Set(selectedIds.value);
  if (next.has(serverId)) next.delete(serverId);
  else next.add(serverId);
  selectedIds.value = next;
}

function selectAllAvailable(): void {
  selectedIds.value = new Set(discovered.value.filter((item) => !item.alreadyImported).map((item) => item.serverId));
}

function clearSelection(): void {
  selectedIds.value = new Set();
}

async function importSelected(): Promise<void> {
  if (selectedIds.value.size === 0) return;
  error.value = "";
  isBusy.value = true;
  try {
    const payloadServers = discovered.value
      .filter((item) => selectedIds.value.has(item.serverId))
      .map((item) => ({
        serverId: item.serverId,
        label: item.name || item.hostname || `Server #${item.serverId}`,
      }));

    const result = await store.importServers({
      panelUrl: form.panelUrl.trim(),
      apiToken: form.apiToken.trim(),
      ...(form.groupName.trim() ? { groupName: form.groupName.trim() } : {}),
      servers: payloadServers,
    });
    toast.show(`Imported ${result.imported.length} server(s).`);
    isOpen.value = false;
  } catch (err) {
    error.value = errorMessage(err);
  } finally {
    isBusy.value = false;
  }
}

function formatSpecs(item: DiscoveredServer): string {
  const parts: string[] = [];
  if (item.details.cpuCores) parts.push(`${item.details.cpuCores} vCPU`);
  if (item.details.memoryMb) {
    parts.push(item.details.memoryMb >= 1024 ? `${(item.details.memoryMb / 1024).toFixed(0)} GB RAM` : `${item.details.memoryMb} MB`);
  }
  if (item.details.diskGb) parts.push(`${item.details.diskGb} GB Disk`);
  return parts.join(" · ");
}

function openManual(): void {
  isOpen.value = false;
  emit("manual");
}
</script>

<template>
  <Modal v-model="isOpen" :title="step === 'connect' ? 'Connect VirtFusion Panel' : 'Import Servers'">
    <form v-if="step === 'connect'" class="space-y-4" @submit.prevent="discover">
      <p class="text-sm text-ash">
        Enter your VirtFusion panel link and API token to fetch and import your servers automatically.
      </p>

      <FormField
        v-model="form.panelUrl"
        label="VirtFusion Panel URL"
        type="url"
        required
        placeholder="https://cp.example.com"
      />

      <FormField
        v-model="form.apiToken"
        label="API Token"
        type="password"
        required
        placeholder="VirtFusion Bearer token"
      />

      <FormField
        v-model="form.groupName"
        label="Assign to Group (optional)"
        placeholder="e.g. Production, Edge"
      />

      <p v-if="error" class="text-sm text-danger">{{ error }}</p>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
        <button type="button" class="text-xs text-ash underline hover:text-paper" @click="openManual">
          Add single server ID manually
        </button>
        <div class="flex gap-2">
          <AppButton type="button" variant="secondary" @click="isOpen = false">Cancel</AppButton>
          <AppButton type="submit" :disabled="isBusy">
            <KeyRound :size="16" />
            {{ isBusy ? "Loading..." : "Load Servers" }}
          </AppButton>
        </div>
      </div>
    </form>

    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ash">
        <span>Found {{ discovered.length }} server(s) · {{ availableCount }} available to import</span>
        <div class="flex gap-3">
          <button type="button" class="text-signal hover:underline" @click="selectAllAvailable">Select all</button>
          <button type="button" class="hover:text-paper hover:underline" @click="clearSelection">Clear</button>
        </div>
      </div>

      <div v-if="discovered.length === 0" class="rounded-xl border border-line bg-surface/50 p-6 text-center text-sm text-ash">
        <Server :size="24" class="mx-auto mb-2 text-ash" />
        No servers were returned for this API token.
      </div>

      <div v-else class="max-h-80 space-y-2 overflow-y-auto pr-1">
        <button
          v-for="item in discovered"
          :key="item.serverId"
          type="button"
          :disabled="item.alreadyImported"
          class="flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors"
          :class="
            item.alreadyImported
              ? 'cursor-not-allowed border-line/60 bg-surface/30 opacity-60'
              : selectedIds.has(item.serverId)
                ? 'border-signal bg-signal/10'
                : 'border-line bg-surface/50 hover:border-signal/50'
          "
          @click="toggle(item.serverId, item.alreadyImported)"
        >
          <span
            class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border"
            :class="
              selectedIds.has(item.serverId) || item.alreadyImported
                ? 'border-signal bg-signal text-paper'
                : 'border-line bg-panel'
            "
          >
            <Check v-if="selectedIds.has(item.serverId) || item.alreadyImported" :size="13" />
          </span>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="truncate font-medium text-paper">
                {{ item.name || item.hostname || `Server #${item.serverId}` }}
              </p>
              <span
                v-if="item.alreadyImported"
                class="rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-ash"
              >
                Already imported
              </span>
              <span
                v-else
                class="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase"
                :class="item.isOnline ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'"
              >
                {{ item.powerState }}
              </span>
            </div>
            <p class="mt-0.5 truncate text-xs text-ash">
              ID {{ item.serverId }}
              <template v-if="item.primaryIp"> · {{ item.primaryIp }}</template>
              <template v-if="item.hostname && item.hostname !== item.name"> · {{ item.hostname }}</template>
            </p>
            <p v-if="formatSpecs(item)" class="mt-1 text-xs text-ash">{{ formatSpecs(item) }}</p>
          </div>
        </button>
      </div>

      <FormField
        v-model="form.groupName"
        label="Assign to Group (optional)"
        placeholder="e.g. Production, Edge"
      />

      <p v-if="error" class="text-sm text-danger">{{ error }}</p>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
        <AppButton type="button" variant="secondary" :disabled="isBusy" @click="step = 'connect'">Back</AppButton>
        <AppButton type="button" :disabled="isBusy || selectedCount === 0" @click="importSelected">
          <Download :size="16" />
          {{ isBusy ? "Importing..." : `Import Selected (${selectedCount})` }}
        </AppButton>
      </div>
    </div>
  </Modal>
</template>
