<script setup lang="ts">
import { computed } from "vue";

import Amount from "@/components/Money/Amount.vue";
import IconBadge from "@/components/Money/IconBadge.vue";
import { categoryIcon, TYPE_ICONS } from "@/core/app/moneyIcons";
import { describeTransaction, directionOf } from "@/core/lib/moneyText";
import type { Currency, MoneyTransaction } from "@/core/types/money/money.type";
import { formatDate } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";

/** Without its date when the list is grouped by date. */
const props = defineProps<{ transaction: MoneyTransaction; isDateHidden?: boolean }>();
defineEmits<{ edit: [] }>();

const money = useMoneyStore();

const row = computed(() => {
  const { type, amount, note, accountId, toAccountId, categoryId, date } = props.transaction;
  const account = money.accounts.get(accountId ?? "");
  const target = money.accounts.get(toAccountId ?? "");
  const category = money.categories.get(categoryId ?? "");
  const currency: Currency = account?.currency ?? "NPR";

  const { title, place } = describeTransaction(props.transaction, money);
  const direction = directionOf(props.transaction);
  const { flows } = money.entries.get(props.transaction.id) ?? {};
  // One currency goes down and the other goes up.
  const isExchange = type === "contra" && target !== undefined && target.currency !== currency;

  return {
    title,
    details: [props.isDateHidden ? "" : formatDate(date, true), place, note].filter(Boolean).join(" · "),
    icon: category ? categoryIcon(category.icon) : TYPE_ICONS[type],
    color: category?.color,
    // Below zero is shown in brackets.
    amount: isExchange ? (flows?.[currency].loaded ?? 0) : direction === "out" ? -Math.abs(amount) : Math.abs(amount),
    currency,
    other: isExchange ? { amount: flows?.[target.currency].loaded ?? 0, currency: target.currency } : null,
    style: { "text-success": direction === "in", "text-danger": direction === "out" },
  };
});
const isShort = computed(() => money.shortIds.has(props.transaction.id));
</script>

<template>
  <button
    type="button"
    class="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface"
    @click="$emit('edit')"
  >
    <IconBadge :icon="row.icon" :color="row.color" />
    <span class="min-w-0 flex-1">
      <span class="block truncate font-medium">{{ row.title }}</span>
      <span class="block truncate text-sm text-ash">{{ row.details }}</span>
      <span v-if="isShort" class="block text-sm text-warning">More dollars than the account had</span>
    </span>
    <span class="shrink-0 text-right tabular-nums">
      <span class="block font-medium" :class="row.style"><Amount :value="row.amount" :currency="row.currency" /></span>
      <span v-if="row.other" class="block font-medium">
        + <Amount :value="row.other.amount" :currency="row.other.currency" />
      </span>
    </span>
  </button>
</template>
