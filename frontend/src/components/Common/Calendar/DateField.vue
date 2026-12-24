<script setup lang="ts">
import { CalendarDays } from "@lucide/vue";
import { computed, ref, useId } from "vue";

import { formatDate, formatEnglishDate, isInRange, MAX_DATE, MIN_DATE, today } from "@/core/utils/date.util";

import Calendar from "./Calendar.vue";

/** One date. The value is an English date such as "2026-12-25", and is shown as a Nepali one. */
const props = withDefaults(
  defineProps<{
    label: string;
    error?: string;
    /** Whether it can be left empty. */
    optional?: boolean;
    min?: string;
    max?: string;
  }>(),
  { min: MIN_DATE, max: MAX_DATE },
);
const value = defineModel<string | null>({ required: true });

const id = useId();
const isOpen = ref(false);
const isTodayAllowed = computed(() => isInRange(today(), { from: props.min, to: props.max }));

function choose(date: string | null): void {
  value.value = date;
  isOpen.value = false;
}
</script>

<template>
  <div>
    <span :id="`${id}-label`" class="mb-1.5 block text-sm font-medium">{{ label }}</span>
    <button
      type="button"
      class="input flex items-center gap-3 text-left"
      aria-haspopup="dialog"
      :aria-labelledby="`${id}-label ${id}-value`"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? `${id}-error` : undefined"
      @click="isOpen = true"
    >
      <span :id="`${id}-value`" class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
        <template v-if="value">
          {{ formatDate(value) }} <span class="text-sm text-ash">{{ formatEnglishDate(value) }}</span>
        </template>
        <span v-else class="text-ash">Choose a date</span>
      </span>
      <CalendarDays :size="18" aria-hidden="true" class="shrink-0 text-ash" />
    </button>
    <p v-if="error" :id="`${id}-error`" class="mt-1.5 text-sm text-danger">{{ error }}</p>

    <Modal v-model="isOpen" :title="label">
      <Calendar
        class="-mx-2 mt-3"
        :selected="{ from: value, to: value }"
        :min="min"
        :max="max"
        @pick="choose"
      />
      <div class="mt-4 flex gap-3">
        <AppButton v-if="optional" variant="ghost" class="flex-1" :disabled="!value" @click="choose(null)">
          Clear
        </AppButton>
        <AppButton variant="secondary" class="flex-1" :disabled="!isTodayAllowed" @click="choose(today())">
          Today
        </AppButton>
      </div>
    </Modal>
  </div>
</template>
