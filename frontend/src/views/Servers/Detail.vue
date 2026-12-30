<script setup lang="ts">
import { ArrowLeft, OctagonAlert, Pencil, Power, PowerOff, RefreshCw, RotateCw, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";

import ServerCharts from "@/components/Servers/ServerCharts.vue";
import ServerForm from "@/components/Servers/ServerForm.vue";
import ServerOfflineState from "@/components/Servers/ServerOfflineState.vue";
import { isNetworkError, useOnlineStatus } from "@/composables/useOnlineStatus";
import type {
  DowntimeEvent,
  LogRange,
  PowerAction,
  ServerLogSummary,
  ServerMetricLog,
  VpsServer,
} from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useRefresh } from "@/stores/App/refresh.store";
import { useToastStore } from "@/stores/App/toast.store";
import { useServersStore } from "@/stores/Servers/servers.store";

const route = useRoute();
const router = useRouter();
const store = useServersStore();
const confirm = useConfirmStore();
const toast = useToastStore();
const { isOnline } = useOnlineStatus(() => void load());

const id = computed(() => String(route.params.id));
const server = shallowRef<VpsServer | null>(null);
const events = ref<DowntimeEvent[]>([]);
const logs = ref<ServerMetricLog[]>([]);
const recentLogs = ref<ServerMetricLog[]>([]);
const summary = shallowRef<ServerLogSummary | null>(null);
const range = ref<LogRange>("7d");

const isLoading = ref(true);
const isOfflineError = ref(false);
const isLogsLoading = ref(false);
const isBusy = ref(false);
const activePower = ref<PowerAction | null>(null);
const isEditOpen = ref(false);

const powerStateLower = computed(() => server.value?.powerState.toLowerCase() ?? "unknown");
const isStopped = computed(() =>
  ["stopped", "shutoff", "shut_off", "off", "poweroff"].includes(powerStateLower.value),
);
const isRunning = computed(() => server.value?.lastStatus === "online" && powerStateLower.value === "running");

const POWER_META: Record<PowerAction, { label: string; title: string; text: string }> = {
  boot: {
    label: "Boot",
    title: "Boot this VPS?",
    text: "Sends a power-on signal via VirtFusion to start the virtual machine.",
  },
  restart: {
    label: "Restart",
    title: "Restart this VPS?",
    text: "Reboots the guest OS. Active connections and running services will briefly interrupt.",
  },
  shutdown: {
    label: "Shutdown",
    title: "Gracefully shut down this VPS?",
    text: "Sends an ACPI shutdown signal so the OS can flush disks and stop services cleanly.",
  },
  poweroff: {
    label: "Force Power Off",
    title: "Force power off this VPS?",
    text: "Immediately cuts virtual power (like pulling the plug). Unsaved data or open filesystems may be damaged.",
  },
};

async function load(): Promise<void> {
  isLoading.value = true;
  isOfflineError.value = false;
  try {
    const detail = await store.fetchDetail(id.value, range.value);
    server.value = detail.server;
    events.value = detail.events;
    logs.value = detail.logs;
    recentLogs.value = detail.recentLogs;
    summary.value = detail.summary;
  } catch (error) {
    isOfflineError.value = isNetworkError(error);
    toast.show(errorMessage(error));
  } finally {
    isLoading.value = false;
  }
}

useRefresh(() => load());

async function changeRange(next: LogRange): Promise<void> {
  range.value = next;
  isLogsLoading.value = true;
  try {
    const data = await store.fetchLogs(id.value, next);
    logs.value = data.logs;
    recentLogs.value = data.recentLogs;
    summary.value = data.summary;
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isLogsLoading.value = false;
  }
}

onMounted(() => {
  void load();
});

async function refresh(): Promise<void> {
  isBusy.value = true;
  try {
    server.value = await store.refreshServer(id.value);
    const detail = await store.fetchDetail(id.value, range.value);
    events.value = detail.events;
    logs.value = detail.logs;
    recentLogs.value = detail.recentLogs;
    summary.value = detail.summary;
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isBusy.value = false;
  }
}

async function runPower(action: PowerAction): Promise<void> {
  const meta = POWER_META[action];
  const ok = await confirm.ask({
    title: meta.title,
    text: `${meta.text} (Server #${server.value?.serverId})`,
    action: meta.label,
  });
  if (!ok) return;

  isBusy.value = true;
  activePower.value = action;
  try {
    server.value = await store.sendPower(id.value, action);
    const data = await store.fetchLogs(id.value, range.value);
    logs.value = data.logs;
    recentLogs.value = data.recentLogs;
    summary.value = data.summary;
    toast.show(`${meta.label} command sent.`);
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isBusy.value = false;
    activePower.value = null;
  }
}

async function remove(): Promise<void> {
  const ok = await confirm.ask({
    title: "Remove this VPS?",
    text: "Removes the saved panel credentials and 30-day logs from Aayam Hub. The VPS itself is untouched.",
    action: "Remove",
  });
  if (!ok) return;

  try {
    await store.removeServer(id.value);
    await router.replace({ name: "servers" });
  } catch (error) {
    toast.show(errorMessage(error));
  }
}

function formatDateTime(ms: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString();
}

function formatMemory(mb?: number | null): string {
  if (!mb) return "—";
  return mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`;
}

function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <RouterLink :to="{ name: 'servers' }" class="inline-flex items-center gap-2 text-sm text-ash hover:text-paper">
        <ArrowLeft :size="16" />
        All servers
      </RouterLink>

      <div v-if="server" class="flex items-center gap-2">
        <AppButton variant="secondary" :disabled="isBusy" @click="refresh">
          <RefreshCw :size="16" :class="{ 'animate-spin': isBusy && !activePower }" />
          Refresh
        </AppButton>
        <AppButton variant="secondary" @click="isEditOpen = true">
          <Pencil :size="16" />
          Edit
        </AppButton>
        <AppButton variant="danger" @click="remove">
          <Trash2 :size="16" />
          Remove
        </AppButton>
      </div>
    </div>

    <ServerOfflineState v-if="!isOnline || isOfflineError" :is-retrying="isLoading" @retry="load()" />

    <div v-else-if="isLoading && !server" class="rounded-xl border border-line bg-panel p-6 text-sm text-ash">
      Loading server...
    </div>

    <template v-else-if="server">
      <!-- Overview & Power Controls -->
      <Panel>
        <div class="space-y-4 p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-xl font-semibold text-paper">
                {{ server.label || server.hostname || `Server #${server.serverId}` }}
              </h1>
              <p class="mt-0.5 text-sm text-ash">{{ server.panelUrl }} · Server ID {{ server.serverId }}</p>
            </div>
            <div class="flex items-center gap-2">
              <span
                v-if="server.suspended"
                class="rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold uppercase text-danger"
              >
                Suspended
              </span>
              <span
                class="rounded-full px-3 py-1 text-xs font-semibold uppercase"
                :class="{
                  'bg-success/15 text-success': server.lastStatus === 'online',
                  'bg-danger/15 text-danger': server.lastStatus === 'offline',
                  'bg-surface text-ash': server.lastStatus === 'unknown',
                }"
              >
                {{ server.lastStatus }} ({{ server.powerState }})
              </span>
            </div>
          </div>

          <p v-if="server.lastError" class="rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {{ server.lastError }}
          </p>

          <!-- Power Actions -->
          <div class="space-y-2 border-t border-line pt-4">
            <p class="text-xs font-medium uppercase tracking-wide text-ash">Power Controls</p>
            <div class="flex flex-wrap gap-2">
              <AppButton :disabled="isBusy || isRunning" @click="runPower('boot')">
                <Power :size="16" />
                {{ activePower === "boot" ? "Booting..." : "Boot" }}
              </AppButton>
              <AppButton variant="secondary" :disabled="isBusy || isStopped" @click="runPower('restart')">
                <RotateCw :size="16" :class="{ 'animate-spin': activePower === 'restart' }" />
                {{ activePower === "restart" ? "Restarting..." : "Restart" }}
              </AppButton>
              <AppButton variant="secondary" :disabled="isBusy || isStopped" @click="runPower('shutdown')">
                <PowerOff :size="16" />
                {{ activePower === "shutdown" ? "Shutting down..." : "Shutdown" }}
              </AppButton>
              <AppButton variant="danger" :disabled="isBusy || isStopped" @click="runPower('poweroff')">
                <OctagonAlert :size="16" />
                {{ activePower === "poweroff" ? "Powering off..." : "Force Power Off" }}
              </AppButton>
            </div>
          </div>
        </div>
      </Panel>

      <!-- Full Server Information -->
      <Panel title="Server Information">
        <dl class="grid grid-cols-1 gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt class="text-ash">Hostname</dt>
            <dd class="font-medium text-paper">{{ server.hostname || "—" }}</dd>
          </div>
          <div>
            <dt class="text-ash">Primary IPv4</dt>
            <dd class="font-mono font-medium text-paper">{{ server.primaryIp || "—" }}</dd>
          </div>
          <div>
            <dt class="text-ash">Operating System</dt>
            <dd class="font-medium text-paper">{{ server.details?.osName || "—" }}</dd>
          </div>
          <div>
            <dt class="text-ash">CPU / Memory / Disk</dt>
            <dd class="font-medium text-paper">
              {{ server.details?.cpuCores ? `${server.details.cpuCores} vCPU` : "—" }}
              · {{ formatMemory(server.details?.memoryMb) }}
              · {{ server.details?.diskGb ? `${server.details.diskGb} GB` : "—" }}
            </dd>
          </div>
          <div>
            <dt class="text-ash">Bandwidth Allocation</dt>
            <dd class="font-medium text-paper">
              {{ server.details?.bandwidthGb ? `${server.details.bandwidthGb} GB` : "—" }}
            </dd>
          </div>
          <div>
            <dt class="text-ash">Node / Location</dt>
            <dd class="font-medium text-paper">
              {{ server.details?.nodeName || "—" }}
              <template v-if="server.details?.location"> ({{ server.details.location }})</template>
            </dd>
          </div>
          <div v-if="server.details?.planName || server.details?.hypervisor">
            <dt class="text-ash">Plan / Hypervisor</dt>
            <dd class="font-medium text-paper">
              {{ [server.details?.planName, server.details?.hypervisor].filter(Boolean).join(" · ") }}
            </dd>
          </div>
          <div v-if="(server.details?.ipv4List?.length ?? 0) > 1">
            <dt class="text-ash">All IPv4 Addresses</dt>
            <dd class="font-mono text-xs text-paper">{{ server.details?.ipv4List?.join(", ") }}</dd>
          </div>
          <div v-if="(server.details?.ipv6List?.length ?? 0) > 0">
            <dt class="text-ash">IPv6 Addresses</dt>
            <dd class="break-all font-mono text-xs text-paper">{{ server.details?.ipv6List?.join(", ") }}</dd>
          </div>
          <div v-if="server.details?.mac">
            <dt class="text-ash">MAC Address</dt>
            <dd class="font-mono text-paper">{{ server.details.mac }}</dd>
          </div>
          <div v-if="server.details?.trafficRxBytes !== undefined || server.details?.trafficTxBytes !== undefined">
            <dt class="text-ash">Network Traffic (RX / TX)</dt>
            <dd class="font-mono text-xs text-paper">
              {{ formatBytes(server.details?.trafficRxBytes) }} / {{ formatBytes(server.details?.trafficTxBytes) }}
            </dd>
          </div>
          <div v-if="server.details?.bootOrder?.length">
            <dt class="text-ash">Boot Order</dt>
            <dd class="font-mono text-xs text-paper">{{ server.details.bootOrder.join(" → ") }}</dd>
          </div>
          <div v-if="server.details?.uuid">
            <dt class="text-ash">UUID</dt>
            <dd class="break-all font-mono text-xs text-paper">{{ server.details.uuid }}</dd>
          </div>
          <div>
            <dt class="text-ash">API Token</dt>
            <dd class="font-mono text-paper">••••{{ server.tokenHint }}</dd>
          </div>
          <div>
            <dt class="text-ash">Last Checked</dt>
            <dd class="text-paper">{{ formatDateTime(server.lastCheckedAt) }}</dd>
          </div>
          <div>
            <dt class="text-ash">Last Downtime</dt>
            <dd class="text-paper">{{ formatDateTime(server.lastDownAt) }}</dd>
          </div>
        </dl>
      </Panel>

      <!-- 30-Day Charts & 5-Min Check Logs -->
      <ServerCharts
        :logs="logs"
        :recent-logs="recentLogs"
        :summary="summary"
        :range="range"
        :memory-total-mb="server.details?.memoryMb"
        :is-loading="isLogsLoading"
        @update:range="changeRange"
      />

      <!-- Downtime Incidents -->
      <Panel title="Downtime Incidents">
        <p v-if="events.length === 0" class="px-4 py-8 text-center text-sm text-ash">
          No downtime recorded yet.
        </p>
        <div v-else class="divide-y divide-line">
          <div v-for="event in events" :key="event.id" class="flex items-start justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p class="font-medium" :class="event.status === 'down' ? 'text-danger' : 'text-success'">
                {{ event.status === "down" ? "Offline" : "Recovered" }}
              </p>
              <p class="text-ash">{{ event.reason || "No details" }}</p>
            </div>
            <div class="text-right text-xs text-ash">
              <p>Down: {{ formatDateTime(event.startedAt) }}</p>
              <p>Up: {{ event.endedAt ? formatDateTime(event.endedAt) : "Ongoing" }}</p>
            </div>
          </div>
        </div>
      </Panel>

      <ServerForm v-model="isEditOpen" :server="server" @update:model-value="!$event && load()" />
    </template>
  </div>
</template>
