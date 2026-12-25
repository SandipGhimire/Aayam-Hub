<script setup lang="ts">
import { ListFilter, Search } from "@lucide/vue";
import { computed, ref } from "vue";

import { NO_FILTER, type HistoryFilter } from "@/core/lib/history";
import { useMoneyStore } from "@/stores/Money/money.store";

/** `isPeriodHidden` is for pages that choose the period in another way. */
const props = defineProps<{ isPeriodHidden?: boolean }>();
const filter = defineModel<HistoryFilter>({ required: true });

const TYPES = [
  { value: "", label: "All types" },
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
  { value: "contra", label: "Contra" },
  { value: "give", label: "Give" },
  { value: "take", label: "Take" },
  { value: "correction", label: "Correction" },
] as const;

const money = useMoneyStore();
const isOpen = ref(false);

const optionsOf = (all: string, items: { id: string; name: string }[]) => [
  { value: "", label: all },
  ...items.map(({ id, name }) => ({ value: id, label: name })).sort((a, b) => a.label.localeCompare(b.label)),
];
const accounts = computed(() => optionsOf("All accounts", money.data.accounts));
const people = computed(() => optionsOf("Everyone", money.data.people));
const categories = computed(() =>
  optionsOf(
    "All categories",
    // "Other" exists for both kinds.
    money.data.categories.map(({ id, name, kind }) => ({ id, name: `${name} (${kind})` })),
  ),
);

/** Search is not counted, because it is always in view. */
const activeCount = computed(() => {
  const { type, accountId, personId, categoryId, period } = filter.value;
  return [type, accountId, personId, categoryId, !props.isPeriodHidden && period].filter(Boolean).length;
});
const canClear = computed(() => activeCount.value > 0 || filter.value.search.trim() !== "");
const clear = () => (filter.value = { ...NO_FILTER });
</script>

<template>
  <div class="space-y-3">
    <div class="flex gap-3">
      <label class="relative min-w-0 flex-1">
        <span class="sr-only">Search transactions</span>
        <Search :size="18" class="pointer-events-none absolute inset-y-0 left-3.5 my-auto text-ash" />
        <input v-model="filter.search" type="search" placeholder="Search notes and names" class="input h-11 py-0 pl-11" />
      </label>
      <AppButton variant="secondary" :aria-expanded="isOpen" @click="isOpen = !isOpen">
        <ListFilter :size="18" />
        Filter<template v-if="activeCount > 0"> ({{ activeCount }})</template>
      </AppButton>
    </div>
    <div
      v-if="isOpen"
      class="grid grid-cols-1 gap-4 rounded-xl border border-line bg-panel p-4 sm:grid-cols-2"
      :class="isPeriodHidden ? 'xl:grid-cols-4' : 'xl:grid-cols-5'"
    >
      <DateRangeField v-if="!isPeriodHidden" v-model="filter.period" label="Period" />
      <SelectField v-model="filter.type" label="Type" :options="TYPES" />
      <SelectField v-model="filter.accountId" label="Account" :options="accounts" />
      <SelectField v-model="filter.personId" label="Person" :options="people" />
      <SelectField v-model="filter.categoryId" label="Category" :options="categories" />
    </div>
    <button
      v-if="canClear"
      type="button"
      class="min-h-9 text-sm font-medium text-signal transition-colors hover:text-signal-strong"
      @click="clear"
    >
      Clear search and filters
    </button>
  </div>
</template>
