<script setup lang="ts">
import { computed } from "vue";

import Amount from "@/components/Money/Amount.vue";
import type { Currency, Split } from "@/core/types/money/money.type";

/** Rupees and dollars apart. A currency without any is left out. With `isStacked`, each is on its own line. */
const props = defineProps<{ value: Split; isStacked?: boolean }>();

const parts = computed(() => {
  const used = (["NPR", "USD"] as Currency[]).filter((currency) => props.value[currency] !== 0);
  return used.length > 0 ? used : (["NPR"] as Currency[]);
});
</script>

<template>
  <span v-for="(currency, index) in parts" :key="currency" :class="{ block: isStacked }">
    <template v-if="index > 0 && !isStacked">, </template>
    <Amount :value="value[currency]" :currency="currency" />
  </span>
</template>
