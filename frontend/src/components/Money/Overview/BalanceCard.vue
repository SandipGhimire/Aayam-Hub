<script setup lang="ts">
import { computed } from "vue";

import Amount from "@/components/Money/Amount.vue";
import AmountsToggle from "@/components/Money/AmountsToggle.vue";
import { useMoneyStore } from "@/stores/Money/money.store";

const money = useMoneyStore();

const others = computed(() => [
  { label: "To collect", amount: money.totals.toCollect },
  { label: "To give", amount: money.totals.toGive },
  { label: money.hasDollars ? "Net rupees" : "Net", amount: money.totals.net },
]);
</script>

<!-- What the user has now, with what others owe and are owed. Dollars stay dollars: every load has its own rate. -->
<template>
  <section aria-label="Balance" class="flex flex-col justify-between rounded-xl border border-line bg-panel p-5">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="text-sm font-medium text-ash">You have</h2>
        <p class="mt-1 text-4xl font-semibold tracking-tight">
          <Amount :value="money.totals.have.NPR" />
        </p>
        <p v-if="money.hasDollars" class="mt-1 text-2xl font-semibold tracking-tight">
          <Amount :value="money.totals.have.USD" currency="USD" />
        </p>
      </div>
      <AmountsToggle class="-mt-2 -mr-2" />
    </div>
    <dl class="mt-5 space-y-2 border-t border-line pt-4">
      <div v-for="item in others" :key="item.label" class="flex justify-between gap-3 text-sm">
        <dt class="text-ash">{{ item.label }}</dt>
        <dd class="font-semibold tabular-nums"><Amount :value="item.amount" /></dd>
      </div>
    </dl>
  </section>
</template>
