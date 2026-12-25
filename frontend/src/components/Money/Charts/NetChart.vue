<script setup lang="ts">
import { computed, ref } from "vue";

import Amount from "@/components/Money/Amount.vue";
import type { NetPoint } from "@/core/lib/money";
import { formatCompact, lineTicks } from "@/core/utils/chart.util";
import { formatDate } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";

import ChartCard from "./ChartCard.vue";

/** The net total over time, one point per day. */
const props = defineProps<{ title: string; points: NetPoint[] }>();

const money = useMoneyStore();
const active = ref<number | null>(null);

const ticks = computed(() => lineTicks(props.points.map(({ net }) => net)));
const last = computed(() => Math.max(props.points.length - 1, 1));

/** Both in percent, from the top left. */
const place = (index: number) => {
  const [top = 0, bottom = 0] = [ticks.value[0], ticks.value.at(-1)];
  return { x: (index / last.value) * 100, y: ((top - (props.points[index]?.net ?? 0)) / (top - bottom)) * 100 };
};
const line = computed(() =>
  props.points
    .map((_, index) => place(index))
    .map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(""),
);
/** A few dates that fit under the line. */
const dates = computed(() =>
  [0, 1, 2, 3].flatMap((part) => props.points[Math.round((part / 3) * (props.points.length - 1))]?.date ?? []),
);
const shown = computed(() => {
  const point = active.value === null ? undefined : props.points[active.value];
  return point && active.value !== null ? { ...point, ...place(active.value) } : null;
});
const summary = computed(() => {
  const [first, end] = [props.points[0], props.points.at(-1)];
  if (!first || !end) return "";
  return `From ${money.show(first.net)} on ${formatDate(first.date)} to ${money.show(end.net)} on ${formatDate(end.date)}`;
});

function follow(event: PointerEvent): void {
  const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const part = (event.clientX - left) / width;
  active.value = Math.round(Math.min(Math.max(part, 0), 1) * (props.points.length - 1));
}

function step(by: number): void {
  const next = (active.value ?? props.points.length - 1) + by;
  active.value = Math.min(Math.max(next, 0), props.points.length - 1);
}
</script>

<template>
  <ChartCard :title="title" :is-empty="points.length < 2" empty-text="The line starts tomorrow.">
    <div class="flex gap-2">
      <div
        aria-hidden="true"
        class="flex h-40 w-9 shrink-0 flex-col justify-between text-right text-xs text-ash"
      >
        <span v-for="tick in ticks" :key="tick" class="-my-2 leading-4 tabular-nums">
          <Amount :value="tick">{{ formatCompact(tick) }}</Amount>
        </span>
      </div>
      <div class="min-w-0 flex-1">
        <div
          class="relative h-40 touch-pan-y"
          role="img"
          tabindex="0"
          :aria-label="summary"
          @pointermove="follow"
          @pointerdown="follow"
          @pointerleave="active = null"
          @blur="active = null"
          @keydown.left.prevent="step(-1)"
          @keydown.right.prevent="step(1)"
        >
          <div aria-hidden="true" class="absolute inset-0 flex flex-col justify-between">
            <span v-for="tick in ticks" :key="tick" class="h-px bg-line" />
          </div>
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" class="absolute size-full overflow-visible">
            <path :d="`${line}L100 100L0 100Z`" class="fill-chart-in/10" />
            <path
              :d="line"
              fill="none"
              stroke-width="2"
              stroke-linejoin="round"
              stroke-linecap="round"
              vector-effect="non-scaling-stroke"
              class="stroke-chart-in"
            />
          </svg>
          <template v-if="shown">
            <span class="absolute inset-y-0 w-px bg-ash/50" :style="{ left: `${shown.x}%` }" />
            <span
              class="absolute size-2.5 -translate-1/2 rounded-full bg-chart-in ring-2 ring-panel"
              :style="{ left: `${shown.x}%`, top: `${shown.y}%` }"
            />
            <span
              class="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-lg shadow-black/40"
              :style="shown.x < 50 ? { left: `calc(${shown.x}% + 12px)` } : { right: `calc(${100 - shown.x}% + 12px)` }"
            >
              <span class="block text-ash">{{ formatDate(shown.date) }}</span>
              <strong class="mt-1 block font-semibold tabular-nums"><Amount :value="shown.net" /></strong>
            </span>
          </template>
        </div>
        <div aria-hidden="true" class="mt-2 flex justify-between text-xs text-ash">
          <span v-for="date in dates" :key="date">{{ formatDate(date, true) }}</span>
        </div>
      </div>
    </div>
  </ChartCard>
</template>
