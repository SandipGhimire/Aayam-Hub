<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ secondsLeft: number; period: number }>();

const RADIUS = 15;
const LENGTH = 2 * Math.PI * RADIUS;
const LAST_SECONDS = 5;

const offset = computed(() => LENGTH * (1 - props.secondsLeft / props.period));
</script>

<!-- How long the code is still valid. Red for the last seconds. -->
<template>
  <span
    class="relative flex size-9 items-center justify-center"
    :class="secondsLeft <= LAST_SECONDS ? 'text-danger' : 'text-signal'"
  >
    <svg viewBox="0 0 36 36" class="absolute inset-0 -rotate-90" fill="none" stroke-width="2.5">
      <circle cx="18" cy="18" :r="RADIUS" class="stroke-line" />
      <circle
        cx="18"
        cy="18"
        :r="RADIUS"
        stroke="currentColor"
        stroke-linecap="round"
        :stroke-dasharray="LENGTH"
        :stroke-dashoffset="offset"
      />
    </svg>
    <span class="text-xs font-semibold tabular-nums">{{ secondsLeft }}</span>
  </span>
</template>
