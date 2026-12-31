<script setup lang="ts">
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Server,
  X,
} from "@lucide/vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import { RouterLink } from "vue-router";

import ServerForm from "@/components/Servers/ServerForm.vue";
import ServerImportModal from "@/components/Servers/ServerImportModal.vue";
import ServerOfflineState from "@/components/Servers/ServerOfflineState.vue";
import { useOnlineStatus } from "@/composables/useOnlineStatus";
import type { ReorderServerItem, ServerStatus, VpsServer } from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";
import { useRefresh } from "@/stores/App/refresh.store";
import { useToastStore } from "@/stores/App/toast.store";
import { useServersStore } from "@/stores/Servers/servers.store";

const store = useServersStore();
const toast = useToastStore();
const { isOnline } = useOnlineStatus(() => void store.load());

useRefresh(() => store.load());

const isImportOpen = ref(false);
const isFormOpen = ref(false);
const editing = shallowRef<VpsServer | null>(null);
const refreshingId = ref<string | null>(null);

const search = ref("");
const statusFilter = ref<"all" | ServerStatus>("all");
const groupByEnabled = ref(true);
const isReorderMode = ref(false);
const collapsedGroups = ref<Set<string>>(new Set());
const draggingId = ref<string | null>(null);
const dragOverId = ref<string | null>(null);
const draggingGroup = ref<string | null>(null);
const dragOverGroup = ref<string | null>(null);

onMounted(() => {
  void store.load();
});

const stats = computed(() => {
  const total = store.servers.length;
  const online = store.servers.filter((s) => s.lastStatus === "online").length;
  const offline = store.servers.filter((s) => s.lastStatus === "offline").length;
  return { total, online, offline };
});

const filteredServers = computed(() => {
  const query = search.value.trim().toLowerCase();
  return store.servers.filter((server) => {
    if (statusFilter.value !== "all" && server.lastStatus !== statusFilter.value) return false;
    if (!query) return true;
    const haystack = [
      server.label,
      server.hostname,
      server.primaryIp,
      server.serverId,
      server.groupName,
      hostOf(server.panelUrl),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
});

interface ServerGroup {
  key: string;
  label: string;
  servers: VpsServer[];
  onlineCount: number;
}

const groupedServers = computed<ServerGroup[]>(() => {
  if (!groupByEnabled.value) {
    const items = filteredServers.value;
    return [
      {
        key: "__all__",
        label: "All Servers",
        servers: items,
        onlineCount: items.filter((s) => s.lastStatus === "online").length,
      },
    ];
  }

  const map = new Map<string, VpsServer[]>();
  const keys: string[] = [];
  for (const server of filteredServers.value) {
    const key = server.groupName.trim() || "__ungrouped__";
    if (!map.has(key)) {
      keys.push(key);
      map.set(key, []);
    }
    map.get(key)!.push(server);
  }

  return keys.map((key) => {
    const list = map.get(key) ?? [];
    return {
      key,
      label: key === "__ungrouped__" ? "Ungrouped" : key,
      servers: list,
      onlineCount: list.filter((s) => s.lastStatus === "online").length,
    };
  });
});

function toggleGroup(key: string): void {
  const next = new Set(collapsedGroups.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  collapsedGroups.value = next;
}

function openImport(): void {
  isImportOpen.value = true;
}

function openManual(): void {
  editing.value = null;
  isFormOpen.value = true;
}

function openEdit(server: VpsServer): void {
  editing.value = server;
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

async function commitOrder(ordered: VpsServer[]): Promise<void> {
  const items: ReorderServerItem[] = ordered.map((server, idx) => ({
    id: server.id,
    sortOrder: idx,
    groupName: server.groupName,
  }));
  try {
    await store.reorderServers(items);
  } catch (error) {
    toast.show(errorMessage(error));
  }
}

async function moveRelative(server: VpsServer, direction: -1 | 1): Promise<void> {
  const list = [...store.servers];
  const idx = list.findIndex((s) => s.id === server.id);
  if (idx === -1) return;

  // Find next/prev server in the same group (when grouped) or overall
  const sameGroup = (other: VpsServer) =>
    !groupByEnabled.value || (other.groupName.trim() || "") === (server.groupName.trim() || "");

  let targetIdx = idx + direction;
  while (targetIdx >= 0 && targetIdx < list.length && !sameGroup(list[targetIdx])) {
    targetIdx += direction;
  }
  if (targetIdx < 0 || targetIdx >= list.length) return;

  const [moved] = list.splice(idx, 1);
  list.splice(targetIdx, 0, moved);
  await commitOrder(list);
}

function onDragStart(serverId: string): void {
  draggingGroup.value = null;
  draggingId.value = serverId;
}

function onDragEnd(): void {
  draggingId.value = null;
  dragOverId.value = null;
  draggingGroup.value = null;
  dragOverGroup.value = null;
}

function onGroupDragStart(groupKey: string): void {
  draggingId.value = null;
  draggingGroup.value = groupKey;
}

async function reorderGroupKeys(sourceKey: string, targetKey: string): Promise<void> {
  if (sourceKey === targetKey) return;
  const buckets = new Map<string, VpsServer[]>();
  const order: string[] = [];
  for (const server of store.servers) {
    const key = server.groupName.trim() || "__ungrouped__";
    if (!buckets.has(key)) {
      order.push(key);
      buckets.set(key, []);
    }
    buckets.get(key)!.push(server);
  }

  const fromIdx = order.indexOf(sourceKey);
  const toIdx = order.indexOf(targetKey);
  if (fromIdx === -1 || toIdx === -1) return;

  const [movedKey] = order.splice(fromIdx, 1);
  order.splice(toIdx, 0, movedKey);
  const flattened = order.flatMap((key) => buckets.get(key) ?? []);
  await commitOrder(flattened);
}

async function moveGroup(groupKey: string, direction: -1 | 1): Promise<void> {
  const keys = groupedServers.value.map((g) => g.key);
  const idx = keys.indexOf(groupKey);
  const targetIdx = idx + direction;
  if (idx === -1 || targetIdx < 0 || targetIdx >= keys.length) return;
  await reorderGroupKeys(groupKey, keys[targetIdx]);
}

async function onDropOnServer(target: VpsServer): Promise<void> {
  if (draggingGroup.value) {
    const targetKey = target.groupName.trim() || "__ungrouped__";
    await onDropOnGroup(targetKey);
    return;
  }
  const sourceId = draggingId.value;
  onDragEnd();
  if (!sourceId || sourceId === target.id) return;

  const list = store.servers.map((s) => ({ ...s }));
  const fromIdx = list.findIndex((s) => s.id === sourceId);
  const toIdx = list.findIndex((s) => s.id === target.id);
  if (fromIdx === -1 || toIdx === -1) return;

  const [moved] = list.splice(fromIdx, 1);
  if (groupByEnabled.value) {
    moved.groupName = target.groupName;
  }
  const insertAt = list.findIndex((s) => s.id === target.id);
  list.splice(insertAt === -1 ? toIdx : insertAt, 0, moved);
  await commitOrder(list);
}

async function onDropOnGroup(groupKey: string): Promise<void> {
  const sourceGroup = draggingGroup.value;
  const sourceId = draggingId.value;
  onDragEnd();
  if (!groupByEnabled.value) return;

  if (sourceGroup) {
    await reorderGroupKeys(sourceGroup, groupKey);
    return;
  }

  if (!sourceId) return;
  const nextGroup = groupKey === "__ungrouped__" ? "" : groupKey;
  const list = store.servers.map((s) => ({ ...s }));
  const fromIdx = list.findIndex((s) => s.id === sourceId);
  if (fromIdx === -1) return;

  list[fromIdx].groupName = nextGroup;
  await commitOrder(list);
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

function formatSpecs(server: VpsServer): string {
  const d = server.details;
  if (!d) return "";
  const parts: string[] = [];
  if (d.cpuCores) parts.push(`${d.cpuCores} vCPU`);
  if (d.memoryMb) parts.push(d.memoryMb >= 1024 ? `${Math.round(d.memoryMb / 1024)} GB RAM` : `${d.memoryMb} MB`);
  if (d.diskGb) parts.push(`${d.diskGb} GB`);
  return parts.join(" · ");
}
</script>

<template>
  <div class="space-y-4">
    <!-- Top Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2 text-xs text-ash">
        <span class="rounded-lg border border-line bg-panel px-2.5 py-1 text-paper">
          Total: <b>{{ stats.total }}</b>
        </span>
        <span class="rounded-lg border border-line bg-panel px-2.5 py-1 text-success">
          Online: <b>{{ stats.online }}</b>
        </span>
        <span
          v-if="stats.offline > 0"
          class="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1 text-danger"
        >
          Offline: <b>{{ stats.offline }}</b>
        </span>
      </div>
      <div class="flex items-center gap-2">
        <AppButton variant="secondary" :disabled="store.isLoading" @click="store.load()">
          <RefreshCw :size="16" :class="{ 'animate-spin': store.isLoading }" />
          Refresh
        </AppButton>
        <AppButton @click="openImport">
          <Plus :size="18" />
          Import VPS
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

    <ServerOfflineState
      v-if="!isOnline || store.isOfflineError"
      :reason="!isOnline ? 'device' : 'server'"
      :is-retrying="store.isLoading"
      @retry="store.load()"
    />

    <template v-else>
      <p v-if="store.loadError" class="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
        {{ store.loadError }}
      </p>

      <!-- Search, Filter, Group & Reorder Controls -->
      <div v-if="store.servers.length > 0" class="flex flex-wrap items-center gap-2.5">
        <div class="relative min-w-[200px] flex-1">
          <Search :size="15" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ash" />
          <input
            v-model="search"
            type="search"
            placeholder="Search name, hostname, IP, group..."
            class="w-full rounded-xl border border-line bg-panel py-2 pr-8 pl-9 text-sm text-paper placeholder:text-ash focus:border-signal focus:outline-none"
          />
          <button
            v-if="search"
            type="button"
            class="absolute top-1/2 right-2.5 -translate-y-1/2 text-ash hover:text-paper"
            aria-label="Clear search"
            @click="search = ''"
          >
            <X :size="14" />
          </button>
        </div>

        <div class="inline-flex rounded-xl border border-line bg-panel p-0.5 text-xs">
          <button
            v-for="tab in ([
              { id: 'all', label: 'All' },
              { id: 'online', label: 'Online' },
              { id: 'offline', label: 'Offline' },
            ] as const)"
            :key="tab.id"
            type="button"
            class="rounded-lg px-2.5 py-1.5 font-medium transition-colors"
            :class="statusFilter === tab.id ? 'bg-signal text-paper' : 'text-ash hover:text-paper'"
            @click="statusFilter = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors"
          :class="
            groupByEnabled
              ? 'border-signal/60 bg-signal/15 text-paper'
              : 'border-line bg-panel text-ash hover:text-paper'
          "
          @click="groupByEnabled = !groupByEnabled"
        >
          <Layers :size="14" />
          Groups
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors"
          :class="
            isReorderMode
              ? 'border-signal bg-signal text-paper'
              : 'border-line bg-panel text-ash hover:text-paper'
          "
          @click="isReorderMode = !isReorderMode"
        >
          <ArrowUpDown :size="14" />
          {{ isReorderMode ? "Done" : "Reorder" }}
        </button>
      </div>

      <p v-if="isReorderMode" class="rounded-xl border border-signal/30 bg-signal/10 px-3.5 py-2 text-xs text-paper">
        Drag cards to reorder or move between groups, or use the arrows on mobile. Changes save automatically.
      </p>

      <EmptyState
        v-if="!store.isLoading && store.servers.length === 0"
        :icon="Server"
        title="No VPS servers yet"
        text="Connect a VirtFusion panel URL and API token to discover and import your servers."
      >
        <AppButton @click="openImport">Connect VirtFusion Panel</AppButton>
      </EmptyState>

      <EmptyState
        v-else-if="!store.isLoading && filteredServers.length === 0"
        :icon="Search"
        title="No matching servers"
        text="Try clearing your search or switching the status filter."
      >
        <AppButton variant="secondary" @click="search = ''; statusFilter = 'all'">Reset Filters</AppButton>
      </EmptyState>

      <!-- Grouped / Ordered Server Sections -->
      <div v-else class="space-y-5">
        <section
          v-for="group in groupedServers"
          :key="group.key"
          class="space-y-2.5 rounded-xl transition-colors"
          :class="dragOverGroup === group.key ? 'ring-1 ring-signal/60' : ''"
          @dragover.prevent="isReorderMode && (dragOverGroup = group.key)"
          @dragleave="dragOverGroup === group.key && (dragOverGroup = null)"
          @drop="isReorderMode && onDropOnGroup(group.key)"
        >
          <div
            v-if="groupByEnabled"
            :draggable="isReorderMode"
            class="flex w-full items-center justify-between rounded-xl border border-line bg-surface/60 px-3.5 py-2 transition-colors hover:border-signal/40"
            @dragstart.stop="isReorderMode && onGroupDragStart(group.key)"
            @dragend="onDragEnd"
          >
            <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left" @click="toggleGroup(group.key)">
              <GripVertical v-if="isReorderMode" :size="15" class="shrink-0 cursor-grab text-ash" />
              <ChevronRight v-if="collapsedGroups.has(group.key)" :size="16" class="shrink-0 text-ash" />
              <ChevronDown v-else :size="16" class="shrink-0 text-ash" />
              <FolderOpen :size="15" class="shrink-0 text-signal" />
              <span class="truncate text-sm font-semibold text-paper">{{ group.label }}</span>
            </button>

            <div class="flex shrink-0 items-center gap-2">
              <span class="text-xs text-ash">{{ group.onlineCount }}/{{ group.servers.length }} online</span>
              <div v-if="isReorderMode" class="flex items-center gap-0.5 text-ash">
                <button
                  type="button"
                  class="rounded p-1 hover:bg-panel hover:text-paper"
                  aria-label="Move group up"
                  @click.stop="moveGroup(group.key, -1)"
                >
                  <ArrowUp :size="14" />
                </button>
                <button
                  type="button"
                  class="rounded p-1 hover:bg-panel hover:text-paper"
                  aria-label="Move group down"
                  @click.stop="moveGroup(group.key, 1)"
                >
                  <ArrowDown :size="14" />
                </button>
              </div>
            </div>
          </div>

          <div
            v-show="!groupByEnabled || !collapsedGroups.has(group.key)"
            class="grid grid-cols-1 gap-3 md:grid-cols-2"
          >
            <div
              v-for="server in group.servers"
              :key="server.id"
              :draggable="isReorderMode"
              class="flex items-start justify-between gap-3 rounded-xl border bg-panel p-4 transition-colors"
              :class="
                dragOverId === server.id
                  ? 'border-signal bg-signal/10'
                  : 'border-line hover:border-signal/50 hover:bg-surface/60'
              "
              @dragstart="isReorderMode && onDragStart(server.id)"
              @dragover.prevent="isReorderMode && (dragOverId = server.id)"
              @dragleave="dragOverId === server.id && (dragOverId = null)"
              @dragend="onDragEnd"
              @drop.stop="isReorderMode && onDropOnServer(server)"
            >
              <div v-if="isReorderMode" class="flex shrink-0 flex-col items-center gap-1 pt-0.5 text-ash">
                <GripVertical :size="16" class="cursor-grab" />
                <button
                  type="button"
                  class="rounded p-0.5 hover:bg-surface hover:text-paper"
                  aria-label="Move up"
                  @click="moveRelative(server, -1)"
                >
                  <ArrowUp :size="14" />
                </button>
                <button
                  type="button"
                  class="rounded p-0.5 hover:bg-surface hover:text-paper"
                  aria-label="Move down"
                  @click="moveRelative(server, 1)"
                >
                  <ArrowDown :size="14" />
                </button>
              </div>

              <RouterLink
                :to="{ name: 'servers.detail', params: { id: server.id } }"
                class="min-w-0 flex-1 space-y-1.5"
              >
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
                <p v-if="formatSpecs(server)" class="truncate text-xs text-ash">
                  {{ formatSpecs(server) }}
                </p>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ash">
                  <span v-if="server.primaryIp" class="font-mono text-paper">{{ server.primaryIp }}</span>
                  <span v-if="server.hostname" class="truncate">{{ server.hostname }}</span>
                  <span>State: {{ server.powerState }}</span>
                  <span>Checked: {{ formatTime(server.lastCheckedAt) }}</span>
                </div>
                <p v-if="server.lastError" class="truncate text-xs text-danger">{{ server.lastError }}</p>
              </RouterLink>

              <div class="flex shrink-0 items-center gap-1.5">
                <button
                  v-if="isReorderMode"
                  type="button"
                  class="rounded-lg border border-line bg-surface p-2 text-ash hover:text-paper"
                  aria-label="Edit server group or label"
                  @click="openEdit(server)"
                >
                  <Pencil :size="15" />
                </button>
                <button
                  type="button"
                  class="rounded-lg border border-line bg-surface p-2 text-ash hover:text-paper"
                  aria-label="Refresh server status"
                  @click.prevent="refreshOne(server.id)"
                >
                  <RefreshCw :size="15" :class="{ 'animate-spin': refreshingId === server.id }" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>

    <ServerImportModal v-model="isImportOpen" @manual="openManual" />
    <ServerForm v-model="isFormOpen" :server="editing" />
  </div>
</template>
