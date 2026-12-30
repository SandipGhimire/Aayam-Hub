<script setup lang="ts">
import { computed, ref, watch } from "vue";

import Amount from "@/components/Money/Amount.vue";
import { findNegativeAccount } from "@/core/lib/money";
import type { MoneyAccount, MoneyPerson } from "@/core/types/money/money.type";
import { parseAmount } from "@/core/utils/amount.util";
import { today } from "@/core/utils/date.util";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useMoneyStore } from "@/stores/Money/money.store";

/** The user types the real balance, and the difference is added as a correction. */
const props = defineProps<{ subject: MoneyAccount | MoneyPerson | null }>();
const isOpen = defineModel<boolean>({ required: true });

const SIDES = [
  { value: "collect", label: "They owe me" },
  { value: "give", label: "I owe them" },
] as const;

const money = useMoneyStore();
const toast = useToastStore();

const text = ref("");
const side = ref<"collect" | "give">("collect");
const note = ref("");
const error = ref("");
const isBusy = ref(false);

const isAccount = computed(() => props.subject !== null && "currency" in props.subject);
const currency = computed(() => (props.subject && "currency" in props.subject ? props.subject.currency : "NPR"));
const balance = computed(() => {
  const id = props.subject?.id ?? "";
  return isAccount.value ? (money.ledger.accounts.get(id)?.balance ?? 0) : (money.ledger.people.get(id) ?? 0);
});

/** `null` when it is not an amount. */
const real = computed(() => {
  const typed = text.value.trim();
  const isNegative = !isAccount.value && side.value === "give";
  const size = parseAmount(typed, currency.value);
  return size === null ? null : isNegative ? -size || 0 : size;
});
const difference = computed(() => (real.value === null ? null : real.value - balance.value));

watch(isOpen, (open) => {
  if (!open) return;
  text.value = "";
  note.value = "";
  error.value = "";
  side.value = balance.value < 0 ? "give" : "collect";
});

async function save(): Promise<void> {
  if (!props.subject || isBusy.value) return;
  error.value = "";
  if (difference.value === null) {
    error.value =
      isAccount.value && text.value.trim().startsWith("-")
        ? "An account can't go below zero."
        : currency.value === "NPR"
          ? "Enter whole rupees, such as 1200."
          : "Enter dollars, such as 15.99.";
    return;
  }
  if (difference.value === 0) {
    isOpen.value = false;
    toast.show("It matches already.");
    return;
  }
  const input = {
    type: "correction" as const,
    date: today(),
    accountId: isAccount.value ? props.subject.id : null,
    amount: difference.value,
    toAccountId: null,
    toAmount: null,
    charge: 0,
    chargeFrom: null,
    price: null,
    personId: isAccount.value ? null : props.subject.id,
    categoryId: null,
    subscriptionId: null,
    note: note.value.trim(),
  };
  if (isAccount.value) {
    const negative = findNegativeAccount(
      {
        accounts: money.data.accounts,
        transactions: [...money.data.transactions, { ...input, id: "__new__", createdAt: Number.MAX_SAFE_INTEGER }],
      },
      [props.subject.id],
    );
    if (negative) {
      error.value = `${negative.name} does not have enough balance.`;
      return;
    }
  }
  isBusy.value = true;
  try {
    await money.add("transactions", input);
    isOpen.value = false;
    toast.show("Balance corrected.");
  } catch (failure) {
    error.value = errorMessage(failure);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" title="Correct the balance">
    <form class="mt-3 space-y-5" novalidate @submit.prevent="save">
      <p class="text-sm leading-relaxed text-ash">
        Type the real balance of {{ subject?.name }}. The app adds the difference as a correction.
      </p>
      <FormField
        v-model="text"
        label="Real balance"
        :prefix="currency === 'USD' ? '$' : 'Rs'"
        :placeholder="currency === 'USD' ? '0.00' : '0'"
        :inputmode="currency === 'USD' ? 'decimal' : 'numeric'"
        autocomplete="off"
        :error="error"
      />
      <SegmentedField v-if="!isAccount" v-model="side" label="Who owes" is-label-hidden :options="SIDES" />
      <FormField v-model="note" label="Note (optional)" autocomplete="off" :maxlength="500" />
      <p v-if="difference" class="rounded-lg bg-surface px-4 py-3 text-sm">
        <span class="text-ash">Difference:</span>
        <span class="ml-2 font-medium tabular-nums">
          {{ difference > 0 ? "+ " : "" }}<Amount :value="difference" :currency="currency" />
        </span>
      </p>
      <div class="modal-actions">
        <AppButton type="submit" class="flex-1" :loading="isBusy">Save</AppButton>
      </div>
    </form>
  </Modal>
</template>
