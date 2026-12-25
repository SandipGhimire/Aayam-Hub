<script setup lang="ts">
import { BellRing } from "@lucide/vue";
import { computed, useId } from "vue";

import { needingReminder } from "@/core/lib/subscriptions";
import { today } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";
import SubscriptionRow from "./SubscriptionRow.vue";

const money = useMoneyStore();
const id = useId();
const alerts = computed(() => needingReminder(money.data.subscriptions, today()));
</script>

<!-- Subscriptions whose reminder has started. They stay until they are renewed or cancelled. -->
<template>
  <section
    v-if="alerts.length > 0"
    :aria-labelledby="id"
    class="min-w-0 overflow-hidden rounded-xl border border-warning/50 bg-panel"
  >
    <h2 :id="id" class="flex items-center gap-2.5 border-b border-line px-4 py-3 text-sm font-semibold">
      <BellRing :size="18" class="shrink-0 text-warning" />
      {{ alerts.length === 1 ? "1 subscription to renew" : `${alerts.length} subscriptions to renew` }}
    </h2>
    <div class="divide-y divide-line">
      <SubscriptionRow v-for="item in alerts" :key="item.id" :subscription="item" can-renew />
    </div>
  </section>
</template>
