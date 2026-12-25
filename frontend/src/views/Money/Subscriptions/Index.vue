<script setup lang="ts">
import { Plus, Repeat } from "@lucide/vue";
import { computed } from "vue";

import Amount from "@/components/Money/Amount.vue";
import SubscriptionAlerts from "@/components/Money/Subscriptions/SubscriptionAlerts.vue";
import SubscriptionRow from "@/components/Money/Subscriptions/SubscriptionRow.vue";
import { byRenewal, needingReminder, yearlyCosts } from "@/core/lib/subscriptions";
import { today } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const money = useMoneyStore();
const forms = useMoneyFormsStore();

const all = computed(() => byRenewal(money.data.subscriptions));
const alertIds = computed(() => new Set(needingReminder(all.value, today()).map(({ id }) => id)));
const upcoming = computed(() => all.value.filter(({ id, archived }) => !archived && !alertIds.value.has(id)));
const cancelled = computed(() => all.value.filter(({ archived }) => archived));

const costs = computed(() => {
  const yearly = yearlyCosts(all.value);
  return [
    { label: "Per month", amounts: yearly.map((item) => ({ ...item, amount: Math.round(item.amount / 12) })) },
    { label: "Per year", amounts: yearly },
  ];
});
</script>

<template>
  <EmptyState
    v-if="all.length === 0"
    :icon="Repeat"
    title="No subscriptions yet"
    text="Add what you pay every month or year. You see it here and on the home page before it renews."
  >
    <AppButton @click="forms.openSubscription(null)">Add subscription</AppButton>
  </EmptyState>

  <div v-else class="space-y-6">
    <dl
      v-if="costs[1]!.amounts.length > 0"
      class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line"
    >
      <div v-for="cost in costs" :key="cost.label" class="bg-panel px-4 py-4 sm:px-5">
        <dt class="text-sm text-ash">{{ cost.label }}</dt>
        <dd v-for="item in cost.amounts" :key="item.currency" class="mt-1 text-lg font-semibold sm:text-2xl">
          <Amount :value="item.amount" :currency="item.currency" />
        </dd>
      </div>
    </dl>

    <SubscriptionAlerts />
    <Panel v-if="upcoming.length > 0" title="Upcoming">
      <SubscriptionRow v-for="item in upcoming" :key="item.id" :subscription="item" />
    </Panel>
    <Panel v-if="cancelled.length > 0" title="Cancelled">
      <SubscriptionRow v-for="item in cancelled" :key="item.id" :subscription="item" />
    </Panel>
    <AppButton variant="secondary" class="w-full sm:w-auto" @click="forms.openSubscription(null)">
      <Plus :size="18" />
      Add subscription
    </AppButton>
  </div>
</template>
