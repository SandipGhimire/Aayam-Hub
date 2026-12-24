<script setup lang="ts">
import { ChevronDown, ChevronLeft, ChevronRight } from "@lucide/vue";
import { computed, nextTick, onScopeDispose, ref, useId, useTemplateRef, watch } from "vue";

import {
  addDays,
  addMonths,
  compareMonths,
  formatEnglishDate,
  MAX_DATE,
  MIN_DATE,
  monthName,
  monthOf,
  monthRange,
  today,
  type NepaliMonth,
  type OpenDateRange,
} from "@/core/utils/date.util";

import CalendarMonth from "./CalendarMonth.vue";
import MonthPicker from "./MonthPicker.vue";

/**
 * A Nepali calendar that shows the English day under each Nepali one. It only shows `selected` and says which day
 * was tapped. What a tap means is up to `DateField` and `DateRangeField`.
 */
const props = withDefaults(
  defineProps<{
    selected: OpenDateRange;
    /** Two months side by side, where the screen is wide enough. */
    double?: boolean;
    min?: string;
    max?: string;
  }>(),
  { min: MIN_DATE, max: MAX_DATE },
);
const emit = defineEmits<{ pick: [date: string] }>();

const id = useId();
const root = useTemplateRef("root");

const wideScreen = matchMedia("(min-width: 40rem)");
const isWide = ref(wideScreen.matches);
const onWidthChange = () => (isWide.value = wideScreen.matches);
wideScreen.addEventListener("change", onWidthChange);
onScopeDispose(() => wideScreen.removeEventListener("change", onWidthChange));

const allowed = computed(() => ({ from: props.min, to: props.max }));
const firstMonth = computed(() => monthOf(props.min));
const lastMonth = computed(() => monthOf(props.max));

const clampDate = (date: string) => (date < props.min ? props.min : date > props.max ? props.max : date);

/** The day the arrow keys start from. */
const focusDate = ref(clampDate(props.selected.from ?? today()));
/** The first month on screen. */
const shown = ref(monthOf(focusDate.value));
const count = computed(() => (props.double && isWide.value ? 2 : 1));
const months = computed(() => Array.from({ length: count.value }, (_, index) => addMonths(shown.value, index)));

/** Which of the months on screen shows the list of months instead. */
const pickerIndex = ref<number | null>(null);
const hovered = ref<string | null>(null);

const canGoBack = computed(() => compareMonths(shown.value, firstMonth.value) > 0);
const canGoOn = computed(() => compareMonths(shown.value, addMonths(lastMonth.value, 1 - count.value)) < 0);

function show(month: NepaliMonth): void {
  const last = addMonths(lastMonth.value, 1 - count.value);
  if (compareMonths(month, last) > 0) shown.value = last;
  else shown.value = compareMonths(month, firstMonth.value) < 0 ? firstMonth.value : month;
}

/** Moves only as far as needed to get a date on screen. */
function reveal(date: string): void {
  const distance = compareMonths(monthOf(date), shown.value);
  if (distance < 0) show(monthOf(date));
  else if (distance >= count.value) show(addMonths(monthOf(date), 1 - count.value));
}

watch(
  () => props.selected.from,
  (from) => {
    if (from === null) return;
    focusDate.value = clampDate(from);
    pickerIndex.value = null;
    reveal(focusDate.value);
  },
);

/** While the end of a range is still open, it follows the mouse. */
const marked = computed<OpenDateRange>(() => {
  const { from, to } = props.selected;
  if (from === null || to !== null || hovered.value === null) return props.selected;
  return hovered.value < from ? { from: hovered.value, to: from } : { from, to: hovered.value };
});

/** The day that Tab goes to. The first one on screen when the focused day is not there. */
const tabDate = computed(() => {
  const distance = compareMonths(monthOf(focusDate.value), shown.value);
  return distance >= 0 && distance < count.value ? focusDate.value : clampDate(monthRange(shown.value).from);
});

function pickMonth(month: NepaliMonth, index: number): void {
  show(addMonths(month, -index));
  pickerIndex.value = null;
}

function pickDay(date: string): void {
  focusDate.value = date;
  emit("pick", date);
}

/** The same day in another month, or that month's last day. */
function inOtherMonth(date: string, months: number): string {
  const month = monthOf(date);
  const { from, to } = monthRange(addMonths(month, months));
  const day = (Date.parse(date) - Date.parse(monthRange(month).from)) / 86_400_000;
  const same = addDays(from, day);
  return same > to ? to : same;
}

const keys: Record<string, (date: string) => string> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  PageUp: (date) => inOtherMonth(date, -1),
  PageDown: (date) => inOtherMonth(date, 1),
  Home: (date) => monthRange(monthOf(date)).from,
  End: (date) => monthRange(monthOf(date)).to,
};

async function onKeydown(event: KeyboardEvent): Promise<void> {
  const date = event.target instanceof HTMLElement ? event.target.dataset.date : undefined;
  const move = keys[event.key];
  if (!date || !move) return;
  event.preventDefault();
  const next = clampDate(move(date));
  focusDate.value = next;
  hovered.value = next;
  reveal(next);
  await nextTick();
  root.value?.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus();
}

/** "Dec 2026 - Jan 2027", the English months that a Nepali one covers. */
function englishMonths(month: NepaliMonth): string {
  const { from, to } = monthRange(month);
  const [start = "", end = ""] = [from, to].map((date) => formatEnglishDate(date).replace(/^\d+ /, ""));
  const [startMonth, startYear] = start.split(" ");
  return end.endsWith(startYear ?? "") ? `${startMonth} - ${end}` : `${start} - ${end}`;
}
</script>

<template>
  <div ref="root" class="grid gap-x-8" :class="{ 'grid-cols-2': count === 2 }" @keydown="onKeydown">
    <section v-for="(month, index) in months" :key="index">
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="calendar-arrow"
          :class="{ invisible: index > 0 || pickerIndex === index }"
          aria-label="Month before"
          :disabled="!canGoBack"
          @click="show(addMonths(shown, -1))"
        >
          <ChevronLeft :size="20" />
        </button>
        <button
          type="button"
          class="min-h-11 min-w-0 flex-1 rounded-lg px-2 transition-colors hover:bg-surface"
          :aria-expanded="pickerIndex === index"
          @click="pickerIndex = pickerIndex === index ? null : index"
        >
          <span :id="`${id}-${index}`" class="flex items-center justify-center gap-1 font-semibold" aria-live="polite">
            {{ monthName(month.month) }} {{ month.year }}
            <ChevronDown
              :size="16"
              aria-hidden="true"
              class="text-ash transition-transform"
              :class="{ 'rotate-180': pickerIndex === index }"
            />
          </span>
          <span class="block text-xs text-ash">{{ englishMonths(month) }}</span>
        </button>
        <button
          type="button"
          class="calendar-arrow"
          :class="{ invisible: index < count - 1 || pickerIndex === index }"
          aria-label="Next month"
          :disabled="!canGoOn"
          @click="show(addMonths(shown, 1))"
        >
          <ChevronRight :size="20" />
        </button>
      </div>

      <MonthPicker
        v-if="pickerIndex === index"
        :month="month"
        :first="firstMonth"
        :last="lastMonth"
        @pick="pickMonth($event, index)"
      />
      <CalendarMonth
        v-else
        :month="month"
        :labelledby="`${id}-${index}`"
        :selected="marked"
        :allowed="allowed"
        :tab-date="tabDate"
        @pick="pickDay"
        @hover="hovered = $event"
      />
    </section>
  </div>
</template>
