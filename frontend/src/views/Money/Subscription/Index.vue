<script setup lang="ts">
import { ArrowLeft, CircleOff, Pencil, ReceiptText, RefreshCw, RotateCcw, Trash2 } from "@lucide/vue";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import Amount from "@/components/Money/Amount.vue";
import AmountPair from "@/components/Money/AmountPair.vue";
import TransactionRow from "@/components/Money/Transactions/TransactionRow.vue";
import { cycleText, renewText } from "@/core/lib/subscriptions";
import type { MenuItem } from "@/core/types/app/menu.type";
import { formatDate, formatEnglishDate, today } from "@/core/utils/date.util";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

/** One subscription, with every payment of it. */
const route = useRoute();
const router = useRouter();
const money = useMoneyStore();
const forms = useMoneyFormsStore();
const confirm = useConfirmStore();

const id = String(route.params.id);
const now = today();
const subscription = computed(() => money.subscriptions.get(id));
const payments = computed(() => money.newestFirst.filter(({ subscriptionId }) => subscriptionId === id));
const paid = computed(() => {
  const total = { NPR: 0, USD: 0 };
  for (const { id } of payments.value) {
    const flows = money.entries.get(id)?.flows;
    total.NPR += flows?.NPR.out ?? 0;
    total.USD += flows?.USD.out ?? 0;
  }
  return total;
});

const details = computed(() => {
  const item = subscription.value;
  if (!item) return [];
  const dateOf = (date: string) => `${formatDate(date)} (${formatEnglishDate(date)})`;
  return [
    ...(item.archived
      ? []
      : [
          { label: "Renews on", text: dateOf(item.renewDate) },
          { label: "Reminder from", text: dateOf(item.alertDate) },
        ]),
    { label: "How often", text: cycleText(item) },
    { label: "Usually paid from", text: money.accounts.get(item.accountId ?? "")?.name ?? "Not chosen" },
    { label: "Category", text: money.categories.get(item.categoryId)?.name ?? "" },
    ...(item.note ? [{ label: "Note", text: item.note }] : []),
  ];
});

async function remove(): Promise<void> {
  const isSure = await confirm.ask({
    title: `Delete ${subscription.value?.name}?`,
    text: "It has no payments, so no balance changes. This can't be undone.",
    action: "Delete",
  });
  if (!isSure) return;
  await router.replace({ name: "money.subscriptions" });
  await money.remove("subscriptions", id);
}

const menu = computed<MenuItem[]>(() => {
  const item = subscription.value;
  if (!item) return [];
  return [
    { label: "Edit", icon: Pencil, action: () => forms.openSubscription(item) },
    {
      label: item.archived ? "Use again" : "Cancel subscription",
      icon: item.archived ? RotateCcw : CircleOff,
      action: () => void money.update("subscriptions", id, { archived: !item.archived }),
    },
    { label: "Delete", icon: Trash2, isDanger: true, isDisabled: money.isUsed(id), action: () => void remove() },
  ];
});
</script>

<template>
  <div>
    <RouterLink
      :to="{ name: 'money.subscriptions' }"
      class="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-ash transition-colors hover:text-paper"
    >
      <ArrowLeft :size="18" />
      Subscriptions
    </RouterLink>

    <EmptyState
      v-if="!subscription"
      :icon="ReceiptText"
      title="Not found"
      text="It may have been deleted on another device."
    />
    <div v-else class="mt-2 grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <section class="min-w-0 rounded-xl border border-line bg-panel p-5">
        <div class="flex items-start gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="text-lg font-semibold break-words">{{ subscription.name }}</h2>
            <p
              class="mt-3 text-sm"
              :class="!subscription.archived && subscription.renewDate < now ? 'text-danger' : 'text-ash'"
            >
              {{ subscription.archived ? "Cancelled" : renewText(subscription, now) }}
            </p>
            <p class="mt-0.5 text-3xl font-semibold tracking-tight">
              <Amount :value="subscription.amount" :currency="subscription.currency" />
            </p>
          </div>
          <ActionMenu class="-mt-2 -mr-3" :label="`Actions for ${subscription.name}`" :items="menu" />
        </div>
        <AppButton v-if="!subscription.archived" class="mt-5 w-full sm:w-auto" @click="forms.renew(subscription)">
          <RefreshCw :size="18" />
          Renew
        </AppButton>
        <dl class="mt-5 space-y-2.5 border-t border-line pt-4 text-sm">
          <div v-for="item in details" :key="item.label" class="flex justify-between gap-4">
            <dt class="shrink-0 text-ash">{{ item.label }}</dt>
            <dd class="min-w-0 text-right break-words">{{ item.text }}</dd>
          </div>
        </dl>
      </section>

      <section class="min-w-0">
        <div class="mb-2.5 flex items-baseline justify-between gap-3">
          <h2 class="text-sm font-semibold text-ash">Payments</h2>
          <p v-if="payments.length > 0" class="text-sm">Total <strong class="font-semibold"><AmountPair :value="paid" /></strong></p>
        </div>
        <Panel>
          <TransactionRow
            v-for="transaction in payments"
            :key="transaction.id"
            :transaction="transaction"
            @edit="forms.editTransaction(transaction)"
          />
          <p v-if="payments.length === 0" class="px-4 py-8 text-center text-sm text-ash">
            None yet. Renewing adds the first one.
          </p>
        </Panel>
      </section>
    </div>
  </div>
</template>
