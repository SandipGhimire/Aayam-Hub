<script setup lang="ts">
import { Download } from "@lucide/vue";
import { computed, ref, shallowRef, watch } from "vue";

import AmountPair from "@/components/Money/AmountPair.vue";
import CategoryBars from "@/components/Money/Charts/CategoryBars.vue";
import ColumnsChart from "@/components/Money/Charts/ColumnsChart.vue";
import Figures from "@/components/Money/Figures.vue";
import PeriodPicker from "@/components/Money/PeriodPicker.vue";
import TransactionFilters from "@/components/Money/TransactionFilters.vue";
import TransactionRow from "@/components/Money/Transactions/TransactionRow.vue";
import { filterTransactions, NO_FILTER, toCsv, type HistoryFilter } from "@/core/lib/history";
import { splitOf, summarize } from "@/core/lib/money";
import { saveFile } from "@/core/native/device";
import { confirmIdentity } from "@/core/native/security";
import {
  addMonths,
  compareMonths,
  fiscalQuarters,
  fiscalYearOf,
  fiscalYearRange,
  formatFiscalYear,
  formatNumericDate,
  formatRange,
  isInRange,
  monthName,
  monthOf,
  monthRange,
  today,
  type DateRange,
  type OpenDateRange,
} from "@/core/utils/date.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const UNITS = [
  { value: "month", label: "Month" },
  { value: "year", label: "Fiscal year" },
  { value: "custom", label: "Custom" },
] as const;
const IN_AND_OUT = [
  { label: "In", color: "bg-chart-in" },
  { label: "Out", color: "bg-chart-out" },
];

/** With more months than this, a chart of them can't be read. */
const MAX_MONTHS = 24;
/** Up to here every month has room for its name. */
const LABELLED_MONTHS = 12;
const PAGE = 20;

const money = useMoneyStore();
const forms = useMoneyFormsStore();
const toast = useToastStore();

const thisMonth = monthOf(today());
const thisYear = fiscalYearOf(today());
const unit = ref<"month" | "year" | "custom">("month");
const month = shallowRef(thisMonth);
const year = ref(thisYear);
const period = ref<DateRange | null>(null);
const filter = ref<HistoryFilter>({ ...NO_FILTER });
const shownCount = ref(PAGE);

const isYear = computed(() => unit.value === "year");
const range = computed<OpenDateRange>(() => {
  if (unit.value === "custom") return period.value ?? { from: null, to: null };
  return isYear.value ? fiscalYearRange(year.value) : monthRange(month.value);
});

/** Everything on the page is made from these: what matches the search and filters, from any time. */
const matching = computed(() => filterTransactions(money.newestFirst, filter.value, money));
const ledger = computed(() => {
  const ids = new Set(matching.value.map(({ id }) => id));
  return { entries: money.ledger.entries.filter(({ transaction }) => ids.has(transaction.id)) };
});
const found = computed(() => matching.value.filter(({ date }) => isInRange(date, range.value)));
const summary = computed(() => summarize(ledger.value, range.value));

const title = computed(() => {
  if (unit.value === "custom") return period.value ? formatRange(period.value) : "All dates";
  if (isYear.value) return `Fiscal year ${formatFiscalYear(year.value)}`;
  return `${monthName(month.value.month)} ${month.value.year}`;
});
const before = computed(() => {
  if (unit.value === "custom") return undefined;
  if (isYear.value) {
    return { title: formatFiscalYear(year.value - 1), summary: summarize(ledger.value, fiscalYearRange(year.value - 1)) };
  }
  const item = addMonths(month.value, -1);
  return { title: monthName(item.month), summary: summarize(ledger.value, monthRange(item)) };
});
const isLatest = computed(() =>
  isYear.value ? year.value >= thisYear : compareMonths(month.value, thisMonth) >= 0,
);

function move(by: number): void {
  if (isYear.value) year.value += by;
  else month.value = addMonths(month.value, by);
}

/** The months of the chart: Shrawan to Asar, or those of the custom period. */
const chartMonths = computed(() => {
  if (unit.value === "month") return [];
  const from = range.value.from ?? matching.value.at(-1)?.date;
  const to = range.value.to ?? matching.value[0]?.date;
  if (!from || !to) return [];
  const months = [monthOf(from)];
  while (compareMonths(months.at(-1)!, monthOf(to)) < 0 && months.length <= MAX_MONTHS) {
    months.push(addMonths(months.at(-1)!, 1));
  }
  return months.length > 1 && months.length <= MAX_MONTHS ? months : [];
});
const columns = computed(() =>
  chartMonths.value.map((item, index) => {
    const days = monthRange(item);
    // A custom period can begin or end in the middle of a month.
    const from = range.value.from && range.value.from > days.from ? range.value.from : days.from;
    const to = range.value.to && range.value.to < days.to ? range.value.to : days.to;
    const { income, expense, flows } = summarize(ledger.value, { from, to });
    const hasLabel = chartMonths.value.length <= LABELLED_MONTHS || index % 3 === 0;
    return {
      label: hasLabel ? monthName(item.month, true) : "",
      title: `${monthName(item.month)} ${item.year}`,
      values: [income, expense],
      amounts: [splitOf(flows, (flow) => flow.in), splitOf(flows, (flow) => flow.out)],
    };
  }),
);
const quarters = computed(() =>
  fiscalQuarters(year.value).map((quarter, index) => ({
    title: `Quarter ${index + 1}`,
    months: `${monthName(monthOf(quarter.from).month)} to ${monthName(monthOf(quarter.to).month)}`,
    ...summarize(ledger.value, quarter),
  })),
);

function openMonth(index: number): void {
  const item = chartMonths.value[index];
  if (!item || compareMonths(item, thisMonth) > 0) return;
  month.value = item;
  unit.value = "month";
}

async function saveCsv(): Promise<void> {
  if (found.value.length === 0) return toast.show("There is nothing to save in this period.");
  if (!(await confirmIdentity("Save your transactions"))) return;
  const { from, to } = range.value;
  const names = {
    month: from ? formatNumericDate(from).slice(0, 7) : "",
    year: `${year.value}-${year.value + 1}`,
    custom: from && to ? `${formatNumericDate(from)}-to-${formatNumericDate(to)}` : "all",
  };
  const text = toCsv([...found.value].reverse(), money, formatNumericDate);
  saveFile(`money-${names[unit.value]}.csv`, new TextEncoder().encode(text));
  toast.show("Saved to your downloads. The file is not encrypted.");
}

watch([filter, range], () => (shownCount.value = PAGE), { deep: true });
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-3">
      <SegmentedField v-model="unit" label="Period" is-label-hidden :options="UNITS" class="w-full sm:w-80" />
      <DateRangeField v-if="unit === 'custom'" v-model="period" label="Period" is-label-hidden class="flex-1 sm:max-w-80" />
      <PeriodPicker
        v-else
        class="flex-1 sm:max-w-72"
        :title="title"
        :unit="unit"
        :is-latest="isLatest"
        @back="move(-1)"
        @next="move(1)"
      />
      <AppButton variant="secondary" class="max-sm:w-full sm:ml-auto" @click="saveCsv">
        <Download :size="18" />
        Save for Excel
      </AppButton>
    </div>

    <TransactionFilters v-model="filter" is-period-hidden />

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <section aria-label="Totals" class="rounded-xl border border-line bg-panel px-4 py-3">
        <Figures :summary="summary" :before="before" />
      </section>
      <CategoryBars title="Spent on" :summary="summary" kind="expense" />
      <CategoryBars title="Earned from" :summary="summary" kind="income" />
      <ColumnsChart
        v-if="columns.length > 0"
        class="md:col-span-2 xl:col-span-3"
        title="In and out per month"
        :groups="columns"
        :series="IN_AND_OUT"
        @choose="openMonth"
      />
      <template v-if="isYear">
        <div class="overflow-hidden rounded-xl border border-line bg-panel md:col-span-2 xl:col-span-3">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-line text-ash">
              <tr>
                <th scope="col" class="px-4 py-3 font-medium">Quarter</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">In</th>
                <th scope="col" class="px-4 py-3 text-right font-medium">Out</th>
                <th scope="col" class="px-4 py-3 text-right font-medium max-sm:hidden">Left</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line tabular-nums">
              <tr v-for="quarter in quarters" :key="quarter.title">
                <th scope="row" class="px-4 py-3 font-medium">
                  {{ quarter.title }} <span class="block font-normal text-ash">{{ quarter.months }}</span>
                </th>
                <td class="px-4 py-3 text-right"><AmountPair :value="splitOf(quarter.flows, (flow) => flow.in)" is-stacked /></td>
                <td class="px-4 py-3 text-right"><AmountPair :value="splitOf(quarter.flows, (flow) => flow.out)" is-stacked /></td>
                <td class="px-4 py-3 text-right max-sm:hidden"><AmountPair :value="splitOf(quarter.flows, (flow) => flow.in - flow.out)" is-stacked /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>

    <Panel :title="found.length === 1 ? '1 transaction' : `${found.length} transactions`">
      <TransactionRow
        v-for="transaction in found.slice(0, shownCount)"
        :key="transaction.id"
        :transaction="transaction"
        @edit="forms.editTransaction(transaction)"
      />
      <p v-if="found.length === 0" class="px-4 py-8 text-center text-sm text-ash">
        Nothing matches in this period. Try another period or clear the filters.
      </p>
      <button
        v-if="found.length > shownCount"
        type="button"
        class="min-h-12 w-full text-sm font-medium text-signal transition-colors hover:text-signal-strong"
        @click="shownCount += PAGE"
      >
        Show more
      </button>
    </Panel>
  </div>
</template>
