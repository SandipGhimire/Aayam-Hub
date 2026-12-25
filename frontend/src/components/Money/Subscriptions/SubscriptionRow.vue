<script setup lang="ts">
import { RefreshCw } from "@lucide/vue";
import { computed } from "vue";

import Amount from "@/components/Money/Amount.vue";
import IconBadge from "@/components/Money/IconBadge.vue";
import { categoryIcon } from "@/core/app/moneyIcons";
import { cycleText, renewText } from "@/core/lib/subscriptions";
import type { MoneySubscription } from "@/core/types/money/money.type";
import { formatDate, today } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

/** With `canRenew`, it has a button for that. */
const props = defineProps<{ subscription: MoneySubscription; canRenew?: boolean }>();
const money = useMoneyStore();
const forms = useMoneyFormsStore();

const now = today();
const icon = computed(() => categoryIcon(money.categories.get(props.subscription.categoryId)?.icon));
const isLate = computed(() => !props.subscription.archived && props.subscription.renewDate < now);
</script>

<template>
  <div class="flex items-center transition-colors hover:bg-surface">
    <RouterLink
      :to="{ name: 'money.subscription', params: { id: subscription.id } }"
      class="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4"
      :class="canRenew ? 'pr-3' : 'pr-4'"
    >
      <IconBadge :icon="icon" :color="subscription.color" />
      <span class="min-w-0 flex-1">
        <span class="block truncate font-medium">{{ subscription.name }}</span>
        <span class="block text-sm" :class="isLate ? 'text-danger' : 'text-ash'">
          <template v-if="subscription.archived">Cancelled</template>
          <template v-else>{{ renewText(subscription, now) }}</template>
        </span>
      </span>
      <span class="shrink-0 text-right">
        <span class="block font-medium tabular-nums">
          <Amount :value="subscription.amount" :currency="subscription.currency" />
        </span>
        <span class="block text-sm text-ash">
          {{ canRenew ? formatDate(subscription.renewDate, true) : cycleText(subscription) }}
        </span>
      </span>
    </RouterLink>
    <AppButton
      v-if="canRenew"
      variant="secondary"
      class="mr-4 shrink-0 max-sm:px-3"
      :aria-label="`Renew ${subscription.name}`"
      @click="forms.renew(subscription)"
    >
      <RefreshCw :size="18" class="sm:hidden" />
      <span class="max-sm:hidden">Renew</span>
    </AppButton>
  </div>
</template>
