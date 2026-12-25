<script setup lang="ts">
import { computed } from "vue";

import AmountPair from "@/components/Money/AmountPair.vue";
import IconBadge from "@/components/Money/IconBadge.vue";
import { categoryIcon } from "@/core/app/moneyIcons";
import type { Summary } from "@/core/lib/money";
import type { CategoryKind } from "@/core/types/money/money.type";
import { useMoneyStore } from "@/stores/Money/money.store";

import ChartCard from "./ChartCard.vue";

/** The bars compare in rupees, with dollars at what they cost. With a `limit`, the smaller categories are added up in one row. */
const props = defineProps<{ title: string; summary: Summary; kind: CategoryKind; limit?: number }>();
const money = useMoneyStore();

const rows = computed(() => {
  const all = [...props.summary.categories]
    .flatMap(([id, { value, amounts }]) => {
      const category = money.categories.get(id);
      if (category?.kind !== props.kind || value <= 0) return [];
      return [{ id, name: category.name, icon: category.icon, color: category.color as string | undefined, value, amounts }];
    })
    .sort((a, b) => b.value - a.value);

  const hasRest = props.limit !== undefined && all.length > props.limit;
  const shown = hasRest ? all.slice(0, props.limit! - 1) : all;
  if (hasRest) {
    const rest = all.slice(shown.length);
    const sum = (read: (item: (typeof rest)[number]) => number) => rest.reduce((total, item) => total + read(item), 0);
    const amounts = { NPR: sum((item) => item.amounts.NPR), USD: sum((item) => item.amounts.USD) };
    shown.push({ id: "rest", name: `${rest.length} more`, icon: "circle-ellipsis", color: undefined, value: sum((item) => item.value), amounts });
  }
  const largest = Math.max(...shown.map(({ value }) => value));
  const total = props.summary[props.kind];
  return shown.map((item) => ({
    ...item,
    width: `${(item.value / largest) * 100}%`,
    share: `${Math.round((item.value / total) * 100)}%`,
  }));
});
</script>

<template>
  <ChartCard :title="title" :is-empty="rows.length === 0" empty-text="Nothing in this period.">
    <ul class="space-y-4">
      <li v-for="row in rows" :key="row.id" class="flex items-center gap-3">
        <IconBadge :icon="categoryIcon(row.icon)" :color="row.color" />
        <div class="min-w-0 flex-1">
          <div class="flex justify-between gap-3 text-sm">
            <span class="truncate font-medium">{{ row.name }}</span>
            <span class="flex shrink-0 gap-2 tabular-nums">
              <AmountPair :value="row.amounts" /> <span class="w-9 text-right text-ash">{{ row.share }}</span>
            </span>
          </div>
          <div aria-hidden="true" class="mt-2 h-2">
            <div
              class="h-full min-w-0.5 rounded-r-sm"
              :class="kind === 'expense' ? 'bg-chart-out' : 'bg-chart-in'"
              :style="{ width: row.width }"
            />
          </div>
        </div>
      </li>
    </ul>
  </ChartCard>
</template>
