<script setup lang="ts">
import { computed } from "vue";

import AmountPair from "@/components/Money/AmountPair.vue";
import { splitOf, type Flow, type Summary } from "@/core/lib/money";

/** In, out and what is left of a period, next to the period before when it is given. */
const props = defineProps<{ summary: Summary; before?: { title: string; summary: Summary } }>();

const FIGURES: { label: string; read: (flow: Flow) => number }[] = [
  { label: "In", read: (flow) => flow.in },
  { label: "Out", read: (flow) => flow.out },
  { label: "Left", read: (flow) => flow.in - flow.out },
];
const OTHERS: typeof FIGURES = [
  { label: "Dollar loads", read: (flow) => flow.loaded },
  { label: "Given", read: (flow) => flow.given },
  { label: "Taken", read: (flow) => flow.taken },
  { label: "Bank charges", read: (flow) => -flow.charge },
  { label: "Corrections", read: (flow) => flow.correction },
];

const figures = computed(() =>
  FIGURES.map(({ label, read }) => ({
    label,
    amounts: splitOf(props.summary.flows, read),
    before: props.before && splitOf(props.before.summary.flows, read),
  })),
);
/** What else happened. Only shown when there is any. */
const others = computed(() =>
  [
    ...OTHERS.map(({ label, read }) => ({ label, amounts: splitOf(props.summary.flows, read) })),
    // What dollars brought in above their cost. It is worked out, and no money of its own.
    { label: "Exchange gain", amounts: { NPR: props.summary.exchange, USD: 0 } },
  ].filter(({ amounts }) => amounts.NPR !== 0 || amounts.USD !== 0),
);
</script>

<template>
  <div>
    <table class="w-full text-left">
      <thead class="sr-only">
        <tr>
          <th scope="col">Figure</th>
          <th scope="col">This period</th>
          <th v-if="before" scope="col">{{ before.title }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="figure in figures" :key="figure.label" class="border-b border-line last:border-0">
          <th scope="row" class="py-2.5 text-sm font-normal text-ash">{{ figure.label }}</th>
          <td class="py-2.5 text-right font-semibold tabular-nums">
            <AmountPair :value="figure.amounts" is-stacked />
            <span v-if="before && figure.before" class="block text-xs font-normal text-ash">
              <AmountPair :value="figure.before" /> in {{ before.title }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
    <dl v-if="others.length > 0" class="space-y-1.5 border-t border-line pt-3 text-sm">
      <div v-for="item in others" :key="item.label" class="flex justify-between gap-3">
        <dt class="text-ash">{{ item.label }}</dt>
        <dd class="text-right tabular-nums"><AmountPair :value="item.amounts" is-stacked /></dd>
      </div>
    </dl>
  </div>
</template>
