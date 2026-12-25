<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";

import Amount from "@/components/Money/Amount.vue";
import IconBadge from "@/components/Money/IconBadge.vue";
import { ACCOUNT_ICONS } from "@/core/app/moneyIcons";
import type { MoneyAccount } from "@/core/types/money/money.type";
import { useMoneyStore } from "@/stores/Money/money.store";

const props = defineProps<{ account: MoneyAccount; isLink?: boolean }>();
const TYPE_LABELS = { cash: "Cash", bank: "Bank", wallet: "Wallet" };

const money = useMoneyStore();
const balance = computed(() => money.ledger.accounts.get(props.account.id)?.balance ?? 0);
</script>

<template>
  <component
    :is="isLink ? RouterLink : 'div'"
    :to="isLink ? { name: 'money.account', params: { id: account.id } } : undefined"
    class="flex items-center gap-3 px-4 py-3"
    :class="{ 'transition-colors hover:bg-surface': isLink }"
  >
    <IconBadge :icon="ACCOUNT_ICONS[account.type]" :color="account.color" />
    <div class="min-w-0 flex-1">
      <h3 class="truncate font-medium">{{ account.name }}</h3>
      <p class="text-sm text-ash">{{ account.archived ? "Archived" : TYPE_LABELS[account.type] }}</p>
    </div>
    <div class="shrink-0 text-right tabular-nums">
      <p class="font-medium" :class="{ 'text-danger': balance < 0 }">
        <Amount :value="balance" :currency="account.currency" />
      </p>
    </div>
    <slot />
  </component>
</template>
