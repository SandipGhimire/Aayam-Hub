<script setup lang="ts">
import { Eye, EyeOff } from "@lucide/vue";

import { useMoneyStore } from "@/stores/Money/money.store";

const money = useMoneyStore();
</script>

<!-- Blurs or shows every amount. -->
<template>
  <button
    type="button"
    class="flex size-11 shrink-0 items-center justify-center rounded-lg text-ash transition-colors hover:bg-surface hover:text-paper"
    :aria-label="money.areAmountsHidden ? 'Show amounts' : 'Hide amounts'"
    @click="money.areAmountsHidden = !money.areAmountsHidden"
  >
    <component :is="money.areAmountsHidden ? EyeOff : Eye" :size="20" />
  </button>
</template>
