<script setup lang="ts">
import { ArrowLeft, Pencil, Power, RefreshCw, RotateCw, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";

import ServerForm from "@/components/Servers/ServerForm.vue";
import type { DowntimeEvent, PowerAction, VpsServer } from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useToastStore } from "@/stores/App/toast.store";
import { useServersStore } from "@/stores/Servers/servers.store";

const route = useRoute();
const router = useRouter();
const store = useServersStore();
const confirm = useConfirmStore();
const toast = useToastStore();

const id = computed(() => String(route.params.id));
const server = shallowRef<VpsServer | null>(null);
const events = ref<DowntimeEvent[]>([]);
const isLoading = ref(true);
const isBusy = ref(false);
const isEditOpen = ref(false);

async function load(): Promise<void> {
  isLoading.value = true;
  try {
    const detail = await store.fetchDetail(id.value);
    server.value = detail.server;
    events.value = detail.events;
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void load();
});

async function refresh(): Promise<void> {
  isBusy.value = true;
  try {
    server.value = await store.refreshServer(id.value);
    const detail = await store.fetchDetail(id.value);
    events.value = detail.events;
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isBusy.value = false;
  }
}

async function runPower(action: PowerAction, label: string): Promise<void> {
  if (action !== "boot") {
    const ok = await confirm.ask({
      title: `${label} this VPS?`,
      text: `This sends a VirtFusion "${action}" command to server #${server.value?.serverId}.`,
      action: label,
    });
    if (!ok) return;
  }

  isBusy.value = true;
  try {
    server.value = await store.sendPower(id.value, action);
    toast.show(`Sent ${action} command.`);
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isBusy.value = false;
  }
}

async function remove(): Promise<void> {
  const ok = await confirm.ask({
    title: "Remove this VPS?",
    text: "Removes the saved panel credentials and downtime history from Aayam Hub. The VPS itself is untouched.",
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
          <RefreshCw :size="16" :class="{ 'animate-spin': isBusy }" />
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

    <div v-if="isLoading && !server" class="rounded-xl border border-line bg-panel p-6 text-sm text-ash">
      Loading server...
    </div>

    <template v-else-if="server">
      <Panel>
        <div class="space-y-4 p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-xl font-semibold text-paper">
                {{ server.label || server.hostname || `Server #${server.serverId}` }}
              </h1>
              <p class="mt-0.5 text-sm text-ash">{{ server.panelUrl }} · Server ID {{ server.serverId }}</p>
            </div>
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

          <dl class="grid grid-cols-1 gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-ash">Hostname</dt>
              <dd class="font-medium text-paper">{{ server.hostname || "—" }}</dd>
            </div>
            <div>
              <dt class="text-ash">Primary IP</dt>
              <dd class="font-mono font-medium text-paper">{{ server.primaryIp || "—" }}</dd>
            </div>
            <div>
              <dt class="text-ash">API Token</dt>
              <dd class="font-mono text-paper">••••{{ server.tokenHint }}</dd>
            </div>
            <div>
              <dt class="text-ash">Last Checked</dt>
              <dd class="text-paper">{{ formatDateTime(server.lastCheckedAt) }}</dd>
            </div>
          </dl>

          <p v-if="server.lastError" class="rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {{ server.lastError }}
          </p>

          <div class="flex flex-wrap gap-2 border-t border-line pt-4">
            <AppButton :disabled="isBusy" @click="runPower('boot', 'Boot')">
              <Power :size="16" />
              Boot
            </AppButton>
            <AppButton variant="secondary" :disabled="isBusy" @click="runPower('restart', 'Restart')">
              <RotateCw :size="16" />
              Restart
            </AppButton>
            <AppButton variant="secondary" :disabled="isBusy" @click="runPower('shutdown', 'Shutdown')">
              Shutdown
            </AppButton>
            <AppButton variant="danger" :disabled="isBusy" @click="runPower('poweroff', 'Power off')">
              Power off
            </AppButton>
          </div>
        </div>
      </Panel>

      <Panel title="Downtime History">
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
