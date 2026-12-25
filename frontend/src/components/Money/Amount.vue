<script setup lang="ts">
import type { Currency } from "@/core/types/money/money.type";
import { formatAmount } from "@/core/utils/amount.util";
import { useMoneyStore } from "@/stores/Money/money.store";

/** The slot is for amounts written in another way, such as on the axis of a chart. */
withDefaults(defineProps<{ value: number; currency?: Currency }>(), { currency: "NPR" });
const money = useMoneyStore();
</script>

<!-- An amount, blurred while amounts are hidden. It takes the same room either way, so nothing moves. -->
<template>
  <span class="whitespace-nowrap">
    <span v-if="money.areAmountsHidden" class="sr-only">Hidden amount</span>
    <span
      class="inline-block transition-[filter] duration-200"
      :class="{ 'blur-[0.45em] select-none': money.areAmountsHidden }"
      :aria-hidden="money.areAmountsHidden || undefined"
    >
      <slot>{{ formatAmount(value, currency) }}</slot>
    </span>
  </span>
</template>
