<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { ref } from "vue";

import { compareMonths, monthName, type NepaliMonth } from "@/core/utils/date.util";

/** Chooses a month of any year, to get far without many taps. */
const props = defineProps<{ month: NepaliMonth; first: NepaliMonth; last: NepaliMonth }>();
const emit = defineEmits<{ pick: [month: NepaliMonth] }>();

const year = ref(props.month.year);

const isAllowed = (month: NepaliMonth) =>
  compareMonths(month, props.first) >= 0 && compareMonths(month, props.last) <= 0;
</script>

<template>
  <div class="flex h-74 flex-col">
    <div class="flex items-center justify-between">
      <button
        type="button"
        class="calendar-arrow"
        aria-label="Year before"
        :disabled="year <= first.year"
        @click="year--"
      >
        <ChevronLeft :size="20" />
      </button>
      <span class="font-semibold tabular-nums" aria-live="polite">{{ year }}</span>
      <button type="button" class="calendar-arrow" aria-label="Next year" :disabled="year >= last.year" @click="year++">
        <ChevronRight :size="20" />
      </button>
    </div>
    <div class="mt-2 grid flex-1 grid-cols-3 gap-2">
      <button
        v-for="number in 12"
        :key="number"
        type="button"
        :disabled="!isAllowed({ year, month: number })"
        :aria-pressed="year === month.year && number === month.month"
        class="rounded-lg text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-30"
        :class="year === month.year && number === month.month ? 'bg-signal text-ink' : 'enabled:hover:bg-surface'"
        @click="emit('pick', { year, month: number })"
      >
        {{ monthName(number) }}
      </button>
    </div>
  </div>
</template>
