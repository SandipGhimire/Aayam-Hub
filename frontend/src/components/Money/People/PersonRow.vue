<script setup lang="ts">
import { computed } from "vue";

import Amount from "@/components/Money/Amount.vue";
import type { MoneyPerson } from "@/core/types/money/money.type";
import { getNameInitials } from "@/core/utils/common.util";
import { formatDate, today } from "@/core/utils/date.util";
import { useMoneyStore } from "@/stores/Money/money.store";

const props = defineProps<{ person: MoneyPerson }>();
const money = useMoneyStore();

const balance = computed(() => money.ledger.people.get(props.person.id) ?? 0);
const side = computed(() => (balance.value > 0 ? "To collect" : balance.value < 0 ? "To give" : "Settled"));
const isOverdue = computed(
  () => balance.value !== 0 && props.person.dueDate !== null && props.person.dueDate < today(),
);
</script>

<template>
  <RouterLink
    :to="{ name: 'money.person', params: { id: person.id } }"
    class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface"
  >
    <span
      aria-hidden="true"
      class="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-sm font-semibold text-ash"
    >
      {{ getNameInitials(person.name) }}
    </span>
    <span class="min-w-0 flex-1">
      <span class="block truncate font-medium">{{ person.name }}</span>
      <span class="block truncate text-sm" :class="isOverdue ? 'text-danger' : 'text-ash'">
        <template v-if="person.archived">Archived</template>
        <template v-else-if="person.dueDate && balance !== 0">
          {{ isOverdue ? "Was due" : "Due" }} {{ formatDate(person.dueDate) }}
        </template>
        <template v-else>{{ person.phone || person.note }}</template>
      </span>
    </span>
    <span class="shrink-0 text-right">
      <span class="block font-medium tabular-nums"><Amount :value="Math.abs(balance)" /></span>
      <span class="block text-sm text-ash">{{ side }}</span>
    </span>
  </RouterLink>
</template>
