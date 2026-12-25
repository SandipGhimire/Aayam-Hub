<script setup lang="ts">
import { computed, ref } from "vue";

import Amount from "@/components/Money/Amount.vue";
import AmountPair from "@/components/Money/AmountPair.vue";
import type { Split } from "@/core/types/money/money.type";
import ChartCard from "./ChartCard.vue";

import { formatCompact, niceMax } from "@/core/utils/chart.util";
import { useMoneyStore } from "@/stores/Money/money.store";

export interface ColumnGroup {
  /** Under the columns. Can be empty when there is no room for all. */
  label: string;
  /** In full, for the tooltip. */
  title: string;
  /** One per series, in rupees, with dollars at what they cost. */
  values: number[];
  /** The same with the currencies apart. */
  amounts: Split[];
  isSelected?: boolean;
}

const props = defineProps<{ title: string; groups: ColumnGroup[]; series: { label: string; color: string }[] }>();
/** The index of the group that was tapped. */
const emit = defineEmits<{ choose: [index: number] }>();

const money = useMoneyStore();
const active = ref<number | null>(null);

const max = computed(() => niceMax(Math.max(0, ...props.groups.flatMap(({ values }) => values))));
const ticks = computed(() => [max.value, max.value / 2, 0]);
const heightOf = (value: number) => `${(Math.max(value, 0) / max.value) * 100}%`;
const hasDollars = computed(() => props.groups.some(({ amounts }) => amounts.some(({ USD }) => USD !== 0)));
const textOf = ({ NPR, USD }: Split) =>
  [NPR !== 0 || USD === 0 ? money.show(NPR) : "", USD !== 0 ? money.show(USD, "USD") : ""].filter(Boolean).join(", ");
const describe = ({ title, amounts }: ColumnGroup) =>
  `${title}: ${props.series.map(({ label }, index) => `${label} ${textOf(amounts[index]!)}`).join(", ")}`;
</script>

<template>
  <ChartCard :title="title" :is-empty="max === 0" empty-text="Nothing in this period.">
    <template v-if="series.length > 1" #aside>
      <ul class="flex gap-4 text-sm text-ash">
        <li v-for="item in series" :key="item.label" class="flex items-center gap-2">
          <span aria-hidden="true" class="size-2.5 rounded-xs" :class="item.color" />
          {{ item.label }}
        </li>
      </ul>
    </template>

    <div class="flex gap-2">
      <div
        aria-hidden="true"
        class="flex h-40 w-9 shrink-0 flex-col justify-between text-right text-xs text-ash"
      >
        <span v-for="tick in ticks" :key="tick" class="-my-2 leading-4 tabular-nums">
          <Amount :value="tick">{{ formatCompact(tick) }}</Amount>
        </span>
      </div>
      <div class="relative flex min-w-0 flex-1">
        <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 top-0 flex h-40 flex-col justify-between">
          <span v-for="tick in ticks" :key="tick" class="h-px bg-line" />
        </div>
        <button
          v-for="(group, index) in groups"
          :key="group.title"
          type="button"
          class="relative min-w-0 flex-1 rounded-md transition-colors hover:bg-surface/60"
          :aria-pressed="group.isSelected"
          :aria-label="describe(group)"
          @click="emit('choose', index)"
          @mouseenter="active = index"
          @mouseleave="active = null"
          @focus="active = index"
          @blur="active = null"
        >
          <span class="flex h-40 items-end justify-center gap-0.5" :class="groups.length > 12 ? 'px-px' : 'px-1'">
            <span
              v-for="(item, position) in series"
              :key="item.label"
              class="w-full max-w-5 rounded-t-sm transition-[height]"
              :class="item.color"
              :style="{
                height: heightOf(group.values[position] ?? 0),
                minHeight: (group.values[position] ?? 0) > 0 ? '2px' : 0,
              }"
            />
          </span>
          <span
            class="mt-2 flex h-4 justify-center text-xs whitespace-nowrap"
            :class="[
              group.isSelected ? 'font-semibold text-paper' : 'text-ash',
              // Phones have no room for a year of months.
              { 'max-sm:invisible': groups.length > 6 && groups.length <= 12 && index % 2 === 1 },
            ]"
          >
            {{ group.label }}
          </span>
          <span
            v-if="active === index"
            aria-hidden="true"
            class="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-surface px-3 py-2 text-left text-xs whitespace-nowrap shadow-lg shadow-black/40"
            :class="index < groups.length / 2 ? 'left-1/2' : 'right-1/2'"
          >
            <span class="block text-ash">{{ group.title }}</span>
            <span v-for="(item, position) in series" :key="item.label" class="mt-1 flex items-center gap-2">
              <span class="h-0.5 w-3" :class="item.color" />
              <strong class="font-semibold tabular-nums"><AmountPair :value="group.amounts[position]!" /></strong>
              <span class="text-ash">{{ item.label }}</span>
            </span>
          </span>
        </button>
      </div>
    </div>
    <p v-if="hasDollars" class="mt-3 text-xs text-ash">Dollars are drawn at what they cost in rupees.</p>
  </ChartCard>
</template>
