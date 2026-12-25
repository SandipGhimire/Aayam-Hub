<script setup lang="ts">
import { ChevronRight, KeyRound, Wallet } from "@lucide/vue";
import { onMounted, ref } from "vue";

import MoneyForms from "@/components/Money/MoneyForms.vue";
import BalanceCard from "@/components/Money/Overview/BalanceCard.vue";
import SubscriptionAlerts from "@/components/Money/Subscriptions/SubscriptionAlerts.vue";
import { publicApi } from "@/core/app/api";
import { health } from "@/core/app/endpoints";
import { useRefresh } from "@/stores/App/refresh.store";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";

const auth = useAuthStore();
const money = useMoneyStore();
const sync = useMoneySyncStore();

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
useRefresh(() => Promise.all([checkServer(), sync.sync()]));
</script>

<template>
  <div class="space-y-8">
    <div>
      <h2 class="text-2xl font-semibold">Welcome back</h2>
      <p class="mt-1 text-sm break-all text-ash">{{ auth.user?.username }}</p>
    </div>

    <SubscriptionAlerts />
    <BalanceCard v-if="money.isReady && money.data.accounts.length > 0" />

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
      <RouterLink
        :to="{ name: 'money' }"
        class="flex items-center gap-4 rounded-b-xl p-4 transition-colors hover:bg-surface"
      >
        <Wallet :size="22" class="shrink-0 text-signal" />
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">Money</h3>
          <p class="text-sm text-ash">Accounts, expenses and subscriptions</p>
        </div>
        <ChevronRight :size="20" class="shrink-0 text-ash" />
      </RouterLink>
    </Panel>

    <Panel title="Status">
      <div class="flex items-center justify-between p-4">
        <span>Server</span>
        <span class="text-sm" :class="server === 'online' ? 'text-success' : 'text-ash'" role="status">
          {{ serverLabels[server] }}
        </span>
      </div>
    </Panel>
    <MoneyForms v-if="money.isReady" />
  </div>
</template>
