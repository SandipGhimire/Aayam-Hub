<script setup lang="ts">
import { ref } from "vue";

import { today, type DateRange } from "@/core/utils/date.util";

/** Only in development, to try the date fields until the Money pages use them. */
const date = ref<string | null>(today());
const dueDate = ref<string | null>(null);
const period = ref<DateRange | null>(null);
</script>

<template>
  <div class="max-w-md space-y-5">
    <DateField v-model="date" label="Date" />
    <DateField v-model="dueDate" label="Due date" optional :min="today()" />
    <DateRangeField v-model="period" label="Period" />
  </div>
</template>
