<script setup lang="ts">
import { CalendarRange } from "@lucide/vue";
import { computed, ref, useId, watch } from "vue";

import {
  addMonths,
  fiscalYearOf,
  fiscalYearRange,
  formatDate,
  formatEnglishDate,
  formatRange,
  MAX_DATE,
  MIN_DATE,
  monthOf,
  monthRange,
  pickInRange,
  today,
  type DateRange,
  type OpenDateRange,
} from "@/core/utils/date.util";

import Calendar from "./Calendar.vue";

/** A period with a first and a last day, as English dates. `null` means all dates. */
withDefaults(defineProps<{ label: string; isLabelHidden?: boolean; placeholder?: string; min?: string; max?: string }>(), {
  placeholder: "All dates",
  min: MIN_DATE,
  max: MAX_DATE,
});
const value = defineModel<DateRange | null>({ required: true });

const id = useId();
const isOpen = ref(false);
/** Only used after Apply, so that closing the sheet changes nothing. */
const draft = ref<OpenDateRange>({ from: null, to: null });

const presets = computed(() => {
  const now = today();
  const month = monthOf(now);
  return [
    { label: "Today", range: { from: now, to: now } },
    { label: "This month", range: monthRange(month) },
    { label: "Last month", range: monthRange(addMonths(month, -1)) },
    { label: "This fiscal year", range: fiscalYearRange(fiscalYearOf(now)) },
  ];
});

const ends = computed(() => [
  { label: "From", date: draft.value.from, isNext: draft.value.from === null },
  { label: "To", date: draft.value.to, isNext: draft.value.from !== null && draft.value.to === null },
]);

watch(isOpen, (open) => {
  if (open) draft.value = { from: value.value?.from ?? null, to: value.value?.to ?? null };
});

const isDraft = ({ from, to }: DateRange) => draft.value.from === from && draft.value.to === to;

function apply(): void {
  const { from, to } = draft.value;
  // Only one day was tapped: the period is that day.
  value.value = from === null ? null : { from, to: to ?? from };
  isOpen.value = false;
}
</script>

<template>
  <div>
    <span :id="`${id}-label`" :class="isLabelHidden ? 'sr-only' : 'mb-1.5 block text-sm font-medium'">{{ label }}</span>
    <button
      type="button"
      class="input flex items-center gap-3 text-left"
      aria-haspopup="dialog"
      :aria-labelledby="`${id}-label ${id}-value`"
      @click="isOpen = true"
    >
      <span :id="`${id}-value`" class="min-w-0 flex-1" :class="{ 'text-ash': !value }">
        {{ value ? formatRange(value) : placeholder }}
      </span>
      <CalendarRange :size="18" aria-hidden="true" class="shrink-0 text-ash" />
    </button>

    <Modal v-model="isOpen" :title="label" wide>
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          v-for="preset in presets"
          :key="preset.label"
          type="button"
          class="min-h-9 rounded-full border px-3 text-sm transition-colors"
          :class="isDraft(preset.range) ? 'border-signal text-signal' : 'border-line text-ash hover:text-paper'"
          :aria-pressed="isDraft(preset.range)"
          @click="draft = preset.range"
        >
          {{ preset.label }}
        </button>
      </div>

      <dl class="mt-3 grid grid-cols-2 gap-3" aria-live="polite">
        <div
          v-for="end in ends"
          :key="end.label"
          class="rounded-lg border px-3 py-2"
          :class="end.isNext ? 'border-signal' : 'border-line'"
        >
          <dt class="text-xs text-ash">{{ end.label }}</dt>
          <dd class="text-sm font-medium">
            <template v-if="end.date">
              {{ formatDate(end.date) }}
              <span class="block text-xs font-normal text-ash">{{ formatEnglishDate(end.date) }}</span>
            </template>
            <span v-else class="block min-h-9 font-normal text-ash">Tap a day</span>
          </dd>
        </div>
      </dl>

      <Calendar
        class="-mx-2 mt-2"
        double
        :selected="draft"
        :min="min"
        :max="max"
        @pick="draft = pickInRange(draft, $event)"
      />

      <div class="mt-4 flex gap-3 sm:justify-end">
        <AppButton
          variant="ghost"
          class="flex-1 sm:flex-none"
          :disabled="draft.from === null"
          @click="draft = { from: null, to: null }"
        >
          Clear
        </AppButton>
        <AppButton class="flex-1 sm:flex-none" @click="apply">Apply</AppButton>
      </div>
    </Modal>
  </div>
</template>
