<script setup lang="ts">
import { ChevronRight, KeyRound, Wallet } from "@lucide/vue";
import { onMounted, ref } from "vue";

import { publicApi } from "@/core/app/api";
import { health } from "@/core/app/endpoints";
import { useRefresh } from "@/stores/App/refresh.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();

const server = ref<"checking" | "online" | "offline">("checking");
const serverLabels = { checking: "Checking", online: "Connected", offline: "Offline" };

async function checkServer(): Promise<void> {
  try {
    await publicApi.get(health);
    server.value = "online";
  } catch {
    server.value = "offline";
  }
}

onMounted(checkServer);
useRefresh(checkServer);
</script>

<template>
  <div class="space-y-8">
    <div>
      <h2 class="text-2xl font-semibold">Welcome back</h2>
      <p class="mt-1 text-sm break-all text-ash">{{ auth.user?.username }}</p>
    </div>

    <Panel title="Modules">
      <RouterLink
        :to="{ name: 'authenticator' }"
        class="flex items-center gap-4 rounded-t-xl p-4 transition-colors hover:bg-surface"
      >
        <KeyRound :size="22" class="shrink-0 text-signal" />
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">Authenticator</h3>
          <p class="text-sm text-ash">Two-factor codes, also offline</p>
        </div>
        <ChevronRight :size="20" class="shrink-0 text-ash" />
      </RouterLink>
      <div class="flex items-center gap-4 p-4">
        <Wallet :size="22" class="shrink-0 text-signal" />
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">Account tracking</h3>
          <p class="text-sm text-ash">Your money accounts in one place</p>
        </div>
        <span class="shrink-0 text-sm text-ash">Coming soon</span>
      </div>
    </Panel>

    <Panel title="Status">
      <div class="flex items-center justify-between p-4">
        <span>Server</span>
        <span class="text-sm" :class="server === 'online' ? 'text-success' : 'text-ash'" role="status">
          {{ serverLabels[server] }}
        </span>
      </div>
    </Panel>
  </div>
</template>
