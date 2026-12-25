<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/vue";

defineProps<{ title: string; isLatest: boolean; unit: "month" | "year" }>();
defineEmits<{ back: []; next: [] }>();
</script>

<!-- The name of a month or year between two arrows. -->
<template>
  <div class="flex items-center">
    <button
      type="button"
      class="calendar-arrow"
      :aria-label="unit === 'month' ? 'Month before' : 'Year before'"
      @click="$emit('back')"
    >
      <ChevronLeft :size="20" />
    </button>
    <h2 class="flex-1 text-center font-semibold" aria-live="polite">{{ title }}</h2>
    <button
      type="button"
      class="calendar-arrow"
      :aria-label="unit === 'month' ? 'Next month' : 'Next year'"
      :disabled="isLatest"
      @click="$emit('next')"
    >
      <ChevronRight :size="20" />
    </button>
  </div>
</template>
