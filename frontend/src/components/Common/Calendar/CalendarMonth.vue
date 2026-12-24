<script setup lang="ts">
import { computed } from "vue";

import {
  calendarWeeks,
  formatDate,
  formatEnglishDate,
  isInRange,
  today,
  WEEKDAYS,
  type NepaliMonth,
  type OpenDateRange,
} from "@/core/utils/date.util";

const props = defineProps<{
  month: NepaliMonth;
  /** The label of the month above it. */
  labelledby: string;
  /** What is marked. For a single date, both ends are the same. */
  selected: OpenDateRange;
  allowed: OpenDateRange;
  /** The one day that Tab goes to. The arrow keys go to the others. */
  tabDate: string;
}>();

const emit = defineEmits<{ pick: [date: string]; hover: [date: string | null] }>();

const SATURDAY = 6;
const now = today();
const weeks = computed(() => calendarWeeks(props.month));

const isEnd = (date: string) => date === props.selected.from || date === props.selected.to;

function isBetween(date: string): boolean {
  const { from, to } = props.selected;
  return from !== null && to !== null && from !== to && isInRange(date, props.selected);
}

/** English day of the month, with the name of the month on its first day. */
function englishDay(date: string): string {
  const [day, month] = formatEnglishDate(date).split(" ");
  return day === "1" ? `1 ${month}` : (day ?? "");
}
</script>

<template>
  <table role="grid" :aria-labelledby="labelledby" class="w-full table-fixed border-collapse">
    <thead>
      <tr>
        <th
          v-for="({ short, long }, weekday) in WEEKDAYS"
          :key="long"
          scope="col"
          :abbr="long"
          class="h-8 text-xs font-medium"
          :class="weekday === SATURDAY ? 'text-danger' : 'text-ash'"
        >
          {{ short }}
        </th>
      </tr>
    </thead>
    <tbody @mouseleave="emit('hover', null)">
      <tr v-for="(week, index) in weeks" :key="index">
        <td
          v-for="(day, weekday) in week"
          :key="weekday"
          role="gridcell"
          :aria-selected="day ? isEnd(day.date) || isBetween(day.date) : undefined"
          class="h-11 p-0"
          :class="
            day &&
            isBetween(day.date) && [
              'bg-signal/15',
              (day.date === selected.from || !week[weekday - 1]) && 'rounded-l-lg',
              (day.date === selected.to || !week[weekday + 1]) && 'rounded-r-lg',
            ]
          "
        >
          <button
            v-if="day"
            type="button"
            :data-date="day.date"
            :disabled="!isInRange(day.date, allowed)"
            :tabindex="day.date === tabDate ? 0 : -1"
            :aria-label="`${WEEKDAYS[weekday]?.long}, ${formatDate(day.date)}, ${formatEnglishDate(day.date)}`"
            :aria-current="day.date === now ? 'date' : undefined"
            class="flex size-full flex-col items-center justify-center rounded-lg leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-30"
            :class="[
              isEnd(day.date)
                ? 'bg-signal text-ink'
                : ['enabled:hover:bg-surface', weekday === SATURDAY ? 'text-danger' : 'text-paper'],
              day.date === now && !isEnd(day.date) && 'ring-1 ring-signal ring-inset',
            ]"
            @click="emit('pick', day.date)"
            @mouseenter="emit('hover', day.date)"
          >
            <span class="text-[0.9375rem] font-medium tabular-nums">{{ day.day }}</span>
            <span
              class="mt-1 text-[0.625rem] whitespace-nowrap tabular-nums"
              :class="isEnd(day.date) ? 'text-ink/70' : 'text-ash'"
            >
              {{ englishDay(day.date) }}
            </span>
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
