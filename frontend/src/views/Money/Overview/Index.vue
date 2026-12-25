<script setup lang="ts">
import { ReceiptText, Wallet } from "@lucide/vue";
import { computed, shallowRef } from "vue";

import AccountRow from "@/components/Money/Accounts/AccountRow.vue";
import CategoryBars from "@/components/Money/Charts/CategoryBars.vue";
import ColumnsChart from "@/components/Money/Charts/ColumnsChart.vue";
import NetChart from "@/components/Money/Charts/NetChart.vue";
import Figures from "@/components/Money/Figures.vue";
import BalanceCard from "@/components/Money/Overview/BalanceCard.vue";
import PersonRow from "@/components/Money/People/PersonRow.vue";
import PeriodPicker from "@/components/Money/PeriodPicker.vue";
import SubscriptionAlerts from "@/components/Money/Subscriptions/SubscriptionAlerts.vue";
import TransactionRow from "@/components/Money/Transactions/TransactionRow.vue";
import { netOverTime, splitOf, summarize } from "@/core/lib/money";
import type { Split } from "@/core/types/money/money.type";
import {
  addDays,
  addMonths,
  compareMonths,
  datesIn,
  formatDate,
  monthName,
  monthOf,
  monthRange,
  today,
  toNepali,
  type NepaliMonth,
} from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const MONTHS_SHOWN = 6;
const NET_DAYS = 90;
const LATEST_SHOWN = 6;
const DUE_WITHIN_DAYS = 14;
const DUE_SHOWN = 5;
/** Every fifth day has room for its number. */
const DAY_LABEL_STEP = 5;

const money = useMoneyStore();
const forms = useMoneyFormsStore();

const now = today();
const thisMonth = monthOf(now);
const month = shallowRef(thisMonth);
/** The last month of the chart. It only moves when the chosen month is not on it. */
const lastMonth = shallowRef(thisMonth);

function chooseMonth(next: NepaliMonth): void {
  month.value = next;
  const distance = compareMonths(lastMonth.value, next);
  if (distance < 0) lastMonth.value = next;
  else if (distance >= MONTHS_SHOWN) lastMonth.value = addMonths(next, MONTHS_SHOWN - 1);
}

const titleOf = ({ year, month }: NepaliMonth) => `${monthName(month)} ${year}`;
const summaryOf = (item: NepaliMonth) => summarize(money.ledger, monthRange(item));

const summary = computed(() => summaryOf(month.value));
const before = computed(() => {
  const item = addMonths(month.value, -1);
  return { title: monthName(item.month), summary: summaryOf(item) };
});

const chartMonths = computed(() =>
  Array.from({ length: MONTHS_SHOWN }, (_, index) => addMonths(lastMonth.value, index - MONTHS_SHOWN + 1)),
);
const monthColumns = computed(() =>
  chartMonths.value.map((item) => {
    const { income, expense, flows } = summaryOf(item);
    return {
      label: monthName(item.month, true),
      title: titleOf(item),
      values: [income, expense],
      amounts: [splitOf(flows, (flow) => flow.in), splitOf(flows, (flow) => flow.out)],
      isSelected: compareMonths(item, month.value) === 0,
    };
  }),
);

/** Per day with an expense. */
const spentOn = computed(() => {
  const days = new Map<string, { expense: number; amounts: Split }>();
  for (const { transaction, result, flows } of money.ledger.entries) {
    const day = days.get(transaction.date) ?? { expense: 0, amounts: { NPR: 0, USD: 0 } };
    day.expense += result.expense;
    day.amounts.NPR += flows.NPR.out;
    day.amounts.USD += flows.USD.out;
    days.set(transaction.date, day);
  }
  return days;
});
const dayColumns = computed(() =>
  datesIn(monthRange(month.value)).map((date) => {
    const { day } = toNepali(date);
    const { expense = 0, amounts = { NPR: 0, USD: 0 } } = spentOn.value.get(date) ?? {};
    return {
      label: day === 1 || day % DAY_LABEL_STEP === 0 ? String(day) : "",
      title: formatDate(date),
      values: [expense],
      amounts: [amounts],
    };
  }),
);

/** From the first thing the app knows, so that the line does not start with a long flat part. */
const netPoints = computed(() => {
  const known = [
    ...money.data.accounts.map(({ openingDate }) => openingDate),
    ...money.data.transactions.map(({ date }) => date),
  ].reduce((first, date) => (date < first ? date : first), now);
  const start = addDays(now, -NET_DAYS);
  return netOverTime(money.ledger, { from: known > start ? known : start, to: now });
});

const latest = computed(() => money.newestFirst.slice(0, LATEST_SHOWN));
const due = computed(() =>
  money.data.people
    .filter(({ id, dueDate }) => dueDate && dueDate <= addDays(now, DUE_WITHIN_DAYS) && money.ledger.people.get(id))
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))
    .slice(0, DUE_SHOWN),
);

const IN_AND_OUT = [
  { label: "In", color: "bg-chart-in" },
  { label: "Out", color: "bg-chart-out" },
];
const SPENT = [{ label: "Spent", color: "bg-chart-out" }];
</script>

<template>
  <EmptyState
    v-if="money.data.accounts.length === 0"
    :icon="Wallet"
    title="Where is your money?"
    text="Add your cash, bank accounts and wallets with what they hold now."
  >
    <AppButton @click="forms.openAccount(null)">Add account</AppButton>
  </EmptyState>

  <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
    <SubscriptionAlerts class="col-span-full" />
    <BalanceCard />
    <NetChart class="xl:col-span-2" :title="money.hasDollars ? 'Net rupees' : 'Net total'" :points="netPoints" />

    <section class="rounded-xl border border-line bg-panel px-4 pt-2 pb-3">
      <PeriodPicker
        class="-mx-2"
        :title="titleOf(month)"
        unit="month"
        :is-latest="compareMonths(month, thisMonth) >= 0"
        @back="chooseMonth(addMonths(month, -1))"
        @next="chooseMonth(addMonths(month, 1))"
      />
      <Figures class="mt-1" :summary="summary" :before="before" />
    </section>
    <ColumnsChart
      title="In and out"
      :groups="monthColumns"
      :series="IN_AND_OUT"
      @choose="chooseMonth(chartMonths[$event]!)"
    />
    <CategoryBars :title="`Spent in ${monthName(month.month)}`" :summary="summary" kind="expense" :limit="5" />
    <ColumnsChart
      class="md:max-xl:col-span-2 xl:col-span-3"
      :title="`Spent each day in ${monthName(month.month)}`"
      :groups="dayColumns"
      :series="SPENT"
    />

    <Panel title="Accounts">
      <AccountRow v-for="account in money.openAccounts" :key="account.id" :account="account" is-link />
    </Panel>
    <Panel title="Latest" class="min-w-0">
      <TransactionRow
        v-for="transaction in latest"
        :key="transaction.id"
        :transaction="transaction"
        @edit="forms.editTransaction(transaction)"
      />
      <RouterLink
        v-if="latest.length > 0"
        :to="{ name: 'money.history' }"
        class="flex min-h-12 items-center justify-center text-sm font-medium text-signal transition-colors hover:text-signal-strong"
      >
        See all
      </RouterLink>
      <EmptyState
        v-else
        :icon="ReceiptText"
        title="No transactions yet"
        text="Add what you spend and get. It shows up here."
      />
    </Panel>
    <Panel title="Due soon" class="min-w-0">
      <PersonRow v-for="person in due" :key="person.id" :person="person" />
      <p v-if="due.length === 0" class="px-4 py-8 text-center text-sm text-ash">
        Nothing to collect or give in the next {{ DUE_WITHIN_DAYS }} days.
      </p>
      <RouterLink
        :to="{ name: 'money.people' }"
        class="flex min-h-12 items-center justify-center text-sm font-medium text-signal transition-colors hover:text-signal-strong"
      >
        All people
      </RouterLink>
    </Panel>
  </div>
</template>
