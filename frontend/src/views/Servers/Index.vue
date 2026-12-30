<script setup lang="ts">
import { AlertTriangle, Plus, RefreshCw, Server, X } from "@lucide/vue";
import { onMounted, ref, shallowRef } from "vue";
import { RouterLink } from "vue-router";

import ServerForm from "@/components/Servers/ServerForm.vue";
import type { VpsServer } from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useServersStore } from "@/stores/Servers/servers.store";

const store = useServersStore();
const toast = useToastStore();

const isFormOpen = ref(false);
const editing = shallowRef<VpsServer | null>(null);
const refreshingId = ref<string | null>(null);

onMounted(() => {
  void store.load();
});

function openAdd(): void {
  editing.value = null;
  isFormOpen.value = true;
}

async function refreshOne(id: string): Promise<void> {
  refreshingId.value = id;
  try {
    await store.refreshServer(id);
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    refreshingId.value = null;
  }
}

async function dismiss(alertId: string): Promise<void> {
  try {
    await store.dismissAlert(alertId);
  } catch (error) {
    toast.show(errorMessage(error));
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function formatTime(ms: number | null): string {
  if (!ms) return "Never";
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-ash">Checked every 5 minutes across your VirtFusion panels.</p>
      <div class="flex items-center gap-2">
        <AppButton variant="secondary" :disabled="store.isLoading" @click="store.load()">
          <RefreshCw :size="16" :class="{ 'animate-spin': store.isLoading }" />
          Refresh
        </AppButton>
        <AppButton @click="openAdd">
          <Plus :size="18" />
          Add VPS
        </AppButton>
      </div>
    </div>

    <!-- Downtime alerts -->
    <div v-if="store.alerts.length > 0" class="space-y-2">
      <div
        v-for="alert in store.alerts"
        :key="alert.id"
        class="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3.5 text-sm"
      >
        <AlertTriangle :size="18" class="mt-0.5 shrink-0 text-danger" />
        <div class="min-w-0 flex-1">
          <p class="font-semibold text-paper">
            {{ alert.serverLabel }}
            <span class="font-normal text-ash">
              — {{ alert.status === "down" ? "Went offline" : "Recovered" }} at {{ formatTime(alert.startedAt) }}
            </span>
          </p>
          <p v-if="alert.reason" class="mt-0.5 text-ash">{{ alert.reason }}</p>
        </div>
        <button
          type="button"
          class="rounded-lg p-1 text-ash hover:bg-surface hover:text-paper"
          aria-label="Dismiss alert"
          @click="dismiss(alert.id)"
        >
          <X :size="16" />
        </button>
      </div>
    </div>

    <p v-if="store.loadError" class="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
      {{ store.loadError }}
    </p>

    <EmptyState
      v-if="!store.isLoading && store.servers.length === 0"
      :icon="Server"
      title="No VPS servers yet"
      text="Add a VirtFusion panel URL, server ID, and API token to monitor uptime and control power."
    >
      <AppButton @click="openAdd">Add VPS</AppButton>
    </EmptyState>

    <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2">
      <RouterLink
        v-for="server in store.servers"
        :key="server.id"
        :to="{ name: 'servers.detail', params: { id: server.id } }"
        class="flex items-start justify-between gap-3 rounded-xl border border-line bg-panel p-4 transition-colors hover:border-signal/50 hover:bg-surface/60"
      >
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex items-center gap-2">
            <span
              class="size-2.5 shrink-0 rounded-full"
              :class="{
                'bg-success': server.lastStatus === 'online',
                'bg-danger': server.lastStatus === 'offline',
                'bg-ash': server.lastStatus === 'unknown',
              }"
            />
            <h2 class="truncate font-semibold text-paper">
              {{ server.label || server.hostname || `Server #${server.serverId}` }}
            </h2>
          </div>
          <p class="truncate text-xs text-ash">
            {{ hostOf(server.panelUrl) }} · ID {{ server.serverId }}
          </p>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ash">
            <span v-if="server.primaryIp" class="font-mono text-paper">{{ server.primaryIp }}</span>
            <span v-if="server.hostname" class="truncate">{{ server.hostname }}</span>
            <span>State: {{ server.powerState }}</span>
            <span>Checked: {{ formatTime(server.lastCheckedAt) }}</span>
          </div>
          <p v-if="server.lastError" class="truncate text-xs text-danger">{{ server.lastError }}</p>
        </div>

        <button
          type="button"
          class="shrink-0 rounded-lg border border-line bg-surface p-2 text-ash hover:text-paper"
          aria-label="Refresh server status"
          @click.prevent="refreshOne(server.id)"
        >
          <RefreshCw :size="15" :class="{ 'animate-spin': refreshingId === server.id }" />
        </button>
      </RouterLink>
    </div>

    <ServerForm v-model="isFormOpen" :server="editing" />
  </div>
</template>
