<script setup lang="ts">
import { KeyRound, Wallet } from "@lucide/vue";
import { onMounted, ref } from "vue";

import { publicApi } from "@/core/app/api";
import { health } from "@/core/app/endpoints";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();

const modules = [
  { icon: KeyRound, title: "Authenticator", text: "Two-factor codes, also offline" },
  { icon: Wallet, title: "Account tracking", text: "Your money accounts in one place" },
];

const server = ref<"checking" | "online" | "offline">("checking");
const serverLabels = { checking: "Checking", online: "Connected", offline: "Offline" };

onMounted(async () => {
  try {
    await publicApi.get(health);
    server.value = "online";
  } catch {
    server.value = "offline";
  }
});
</script>

<template>
  <div class="space-y-8">
    <div>
      <h2 class="text-2xl font-semibold">Welcome back</h2>
      <p class="mt-1 text-sm break-all text-ash">{{ auth.user?.username }}</p>
    </div>

    <Panel title="Modules">
      <div v-for="item in modules" :key="item.title" class="flex items-center gap-4 p-4">
        <component :is="item.icon" :size="22" class="shrink-0 text-signal" />
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">{{ item.title }}</h3>
          <p class="text-sm text-ash">{{ item.text }}</p>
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
