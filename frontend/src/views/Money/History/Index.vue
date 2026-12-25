<script setup lang="ts">
import { ReceiptText, SearchX } from "@lucide/vue";
import { computed, ref, watch } from "vue";

import TransactionFilters from "@/components/Money/TransactionFilters.vue";
import TransactionRow from "@/components/Money/Transactions/TransactionRow.vue";
import { filterTransactions, groupByDate, NO_FILTER, type HistoryFilter } from "@/core/lib/history";
import { formatDate, formatEnglishDate } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const PAGE = 100;

const money = useMoneyStore();
const forms = useMoneyFormsStore();

const filter = ref<HistoryFilter>({ ...NO_FILTER });
const shownCount = ref(PAGE);

const found = computed(() => filterTransactions(money.newestFirst, filter.value, money));
const groups = computed(() => groupByDate(found.value.slice(0, shownCount.value)));

watch(filter, () => (shownCount.value = PAGE), { deep: true });
</script>

<template>
  <div class="space-y-5">
    <TransactionFilters v-model="filter" />

    <EmptyState
      v-if="money.data.transactions.length === 0"
      :icon="ReceiptText"
      title="No transactions yet"
      text="Everything you add shows up here."
    />
    <EmptyState v-else-if="found.length === 0" :icon="SearchX" title="Nothing found" />
    <template v-else>
      <p role="status" class="text-sm text-ash">
        {{ found.length === 1 ? "1 transaction" : `${found.length} transactions` }}
      </p>
      <section v-for="group in groups" :key="group.date">
        <h2 class="mb-2 flex items-baseline gap-2 text-sm font-semibold">
          {{ formatDate(group.date) }}
          <span class="font-normal text-ash">{{ formatEnglishDate(group.date) }}</span>
        </h2>
        <Panel>
          <TransactionRow
            v-for="transaction in group.items"
            :key="transaction.id"
            :transaction="transaction"
            is-date-hidden
            @edit="forms.editTransaction(transaction)"
          />
        </Panel>
      </section>
      <AppButton v-if="found.length > shownCount" variant="secondary" class="w-full" @click="shownCount += PAGE">
        Show more
      </AppButton>
    </template>
  </div>
</template>
