<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

import { findNegativeAccount } from "@/core/lib/money";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { AccountType, Currency, MoneyAccount } from "@/core/types/money/money.type";
import { amountToText, formatPrice, parseAmount, parsePrice } from "@/core/utils/amount.util";
import { DEFAULT_COLOR } from "@/core/utils/color.util";
import { today } from "@/core/utils/date.util";
import { errorMessage } from "@/core/utils/error.util";
import { useMoneyStore, type RowInput } from "@/stores/Money/money.store";

/** Adds an account when none is given. */
const props = defineProps<{ account: MoneyAccount | null }>();
const isOpen = defineModel<boolean>({ required: true });

const TYPES = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "wallet", label: "Wallet" },
] as const;
const CURRENCIES = [
  { value: "NPR", label: "Rupees" },
  { value: "USD", label: "Dollars" },
] as const;
const PLACEHOLDERS = { cash: "Pocket", bank: "Savings", wallet: "eSewa" };

const money = useMoneyStore();

const form = reactive({
  name: "",
  type: "bank" as AccountType,
  currency: "NPR" as Currency,
  openingBalance: "",
  openingPrice: "",
  openingDate: "" as string | null,
  color: DEFAULT_COLOR,
});
const errors = ref<FieldErrors>({});
const message = ref("");
const isBusy = ref(false);

const isCurrencyFixed = computed(() => props.account !== null && money.isUsed(props.account.id));
const isDollars = computed(() => form.currency === "USD");
const hasOpeningDollars = computed(() => {
  if (!isDollars.value) return false;
  const text = form.openingBalance.trim();
  if (!text || text.startsWith("-")) return false;
  const parsed = parseAmount(text, "USD");
  return parsed === null || parsed > 0;
});

watch(isOpen, (open) => {
  if (!open) return;
  const { account } = props;
  Object.assign(form, {
    name: account?.name ?? "",
    type: account?.type ?? "bank",
    currency: account?.currency ?? "NPR",
    openingBalance: account?.openingBalance ? amountToText(account.openingBalance, account.currency) : "",
    openingPrice: account?.openingPrice ? formatPrice(account.openingPrice) : "",
    openingDate: account?.openingDate ?? today(),
    color: account?.color ?? DEFAULT_COLOR,
  });
  errors.value = {};
  message.value = "";
});

function read(): RowInput<"accounts"> | null {
  const { currency, type, color } = form;
  const found: FieldErrors = {};
  const name = form.name.trim();
  if (!name) found.name = ["Enter a name."];

  const text = form.openingBalance.trim();
  const size = text ? parseAmount(text, currency) : 0;
  if (size === null) {
    found.openingBalance = [
      text.startsWith("-")
        ? "An account can't start below zero."
        : isDollars.value
          ? "Enter dollars, such as 15.99."
          : "Enter whole rupees, such as 1200.",
    ];
  } else if (props.account && size < props.account.openingBalance) {
    const negative = findNegativeAccount(
      { accounts: [{ ...props.account, openingBalance: size }], transactions: money.data.transactions },
      [props.account.id],
    );
    if (negative) found.openingBalance = [`${negative.name} does not have enough balance.`];
  }

  const priceText = isDollars.value && size ? form.openingPrice.trim() : "";
  const openingPrice = priceText ? parsePrice(priceText) : null;
  if (priceText && !openingPrice) found.openingPrice = ["Enter the rate per dollar, such as 135.50."];

  errors.value = found;
  if (Object.keys(found).length > 0) return null;
  return {
    name,
    type,
    currency,
    color,
    openingBalance: size ?? 0,
    openingDate: form.openingDate ?? today(),
    openingPrice,
    archived: props.account?.archived ?? false,
  };
}

async function save(): Promise<void> {
  const input = read();
  message.value = "";
  if (!input || isBusy.value) return;
  isBusy.value = true;
  try {
    if (props.account) await money.update("accounts", props.account.id, input);
    else await money.add("accounts", input);
    isOpen.value = false;
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="account ? 'Edit account' : 'Add account'">
    <form class="mt-5 space-y-5" novalidate @submit.prevent="save">
      <SegmentedField v-model="form.type" label="Type" :options="TYPES" />
      <FormField
        v-model="form.name"
        label="Name"
        :placeholder="PLACEHOLDERS[form.type]"
        autocomplete="off"
        :maxlength="100"
        :error="errors.name?.[0]"
      />
      <div>
        <SegmentedField v-model="form.currency" label="Currency" :options="CURRENCIES" :disabled="isCurrencyFixed" />
        <p v-if="isCurrencyFixed" class="mt-1.5 text-sm text-ash">Fixed, because this account is in use.</p>
        <p v-if="errors.currency" class="mt-1.5 text-sm text-danger">{{ errors.currency[0] }}</p>
      </div>
      <FormField
        v-model="form.openingBalance"
        label="Opening balance"
        :prefix="isDollars ? '$' : 'Rs'"
        :placeholder="isDollars ? '0.00' : '0'"
        :inputmode="isDollars ? 'decimal' : 'numeric'"
        autocomplete="off"
        hint="What it held before the first transaction you add. Leave empty or 0 to start empty."
        :error="errors.openingBalance?.[0]"
      />
      <FormField
        v-if="hasOpeningDollars"
        v-model="form.openingPrice"
        label="Rate per dollar (optional)"
        prefix="Rs"
        placeholder="0.00"
        inputmode="decimal"
        autocomplete="off"
        hint="Leave empty if these dollars have no NPR rate until converted."
        :error="errors.openingPrice?.[0]"
      />
      <DateField v-model="form.openingDate" label="Opening date" :error="errors.openingDate?.[0]" />
      <ColorField v-model="form.color" />
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <div class="modal-actions">
        <AppButton type="submit" class="flex-1" :loading="isBusy">Save</AppButton>
      </div>
    </form>
  </Modal>
</template>
