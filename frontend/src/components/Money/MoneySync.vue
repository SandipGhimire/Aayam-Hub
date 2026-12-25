<script setup lang="ts">
import { computed, ref } from "vue";

import SyncBadge from "@/components/Sync/SyncBadge.vue";
import SyncProblems from "@/components/Sync/SyncProblems.vue";
import { targetOf } from "@/core/lib/moneyData";
import type { MoneyChange, MoneyKind } from "@/core/types/money/money.type";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";

const money = useMoneyStore();
const sync = useMoneySyncStore();
const isShowingProblems = ref(false);

const VERBS = { add: "Add", update: "Change", remove: "Delete" };
const NOUNS: Record<MoneyKind, string> = {
  accounts: "account",
  people: "person",
  categories: "category",
  subscriptions: "subscription",
  transactions: "transaction",
};

function describe(change: MoneyChange): string {
  const { kind } = change;
  const row = change.type === "add" ? change.row : money.data[kind].find(({ id }) => id === targetOf(change));
  const name = row && ("name" in row ? row.name : row.note);
  return `${VERBS[change.type]} ${NOUNS[kind]}${name ? `: ${name}` : ""}`;
}

const problems = computed(() => money.problems.map(({ id, change, error }) => ({ id, error, title: describe(change) })));
const find = (id: string) => money.problems.find((problem) => problem.id === id)!;
</script>

<template>
  <SyncBadge is-compact :status="sync.status" @refresh="sync.refresh" @show-problems="isShowingProblems = true" />
  <SyncProblems
    v-model="isShowingProblems"
    :problems="problems"
    @retry="sync.retry(find($event))"
    @discard="sync.discard(find($event))"
  />
</template>
