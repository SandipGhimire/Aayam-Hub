<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

import { addCycle, readSchedule, scheduleOf, type Schedule } from "@/core/lib/subscriptions";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { Currency, MoneySubscription } from "@/core/types/money/money.type";
import { amountToText, parseAmount } from "@/core/utils/amount.util";
import { DEFAULT_COLOR } from "@/core/utils/color.util";
import { addDays, today } from "@/core/utils/date.util";
import { errorMessage } from "@/core/utils/error.util";
import { useSettingsStore } from "@/stores/App/settings.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import ScheduleFields from "./ScheduleFields.vue";

/** Adds a subscription when none is given. */
const props = defineProps<{ subscription: MoneySubscription | null }>();
const isOpen = defineModel<boolean>({ required: true });

const CURRENCIES = [
  { value: "NPR", label: "Rupees" },
  { value: "USD", label: "Dollars" },
] as const;

const money = useMoneyStore();
const settings = useSettingsStore();

/** Monthly from today, with the reminder from the settings. */
function newSchedule(): Schedule {
  const cycle = { cycleCount: 1, cycleUnit: "month" } as const;
  const { remindDays } = settings;
  const renewDate = addCycle(today(), cycle);
  return scheduleOf({ ...cycle, renewDate, remindDays, alertDate: addDays(renewDate, -remindDays) });
}

const form = reactive({
  name: "",
  currency: "NPR" as Currency,
  amount: "",
  accountId: "",
  categoryId: "",
  color: DEFAULT_COLOR,
  note: "",
});
const schedule = ref<Schedule>(newSchedule());
const errors = ref<FieldErrors>({});
const message = ref("");
const isBusy = ref(false);

const accountOptions = computed(() => [
  { value: "", label: "Choose when paying" },
  ...money.data.accounts
    .filter(({ id, archived }) => !archived || id === props.subscription?.accountId)
    .filter(({ currency }) => currency === form.currency)
    .map(({ id, name }) => ({ value: id, label: name })),
]);
const categoryOptions = computed(() =>
  money.data.categories
    .filter(({ id, kind, archived }) => kind === "expense" && (!archived || id === props.subscription?.categoryId))
    .map(({ id, name }) => ({ value: id, label: name })),
);

function usualCategory(): string {
  const options = categoryOptions.value;
  return (options.find(({ label }) => label === "Subscriptions") ?? options[0])?.value ?? "";
}

watch(isOpen, (open) => {
  if (!open) return;
  const { subscription } = props;
  Object.assign(form, {
    name: subscription?.name ?? "",
    currency: subscription?.currency ?? "NPR",
    amount: subscription ? amountToText(subscription.amount, subscription.currency) : "",
    accountId: subscription?.accountId ?? "",
    categoryId: subscription?.categoryId ?? usualCategory(),
    color: subscription?.color ?? DEFAULT_COLOR,
    note: subscription?.note ?? "",
  });
  schedule.value = subscription ? scheduleOf(subscription) : newSchedule();
  errors.value = {};
  message.value = "";
});

function changeCurrency(currency: Currency): void {
  form.currency = currency;
  form.accountId = "";
}

async function save(): Promise<void> {
  if (isBusy.value) return;
  const name = form.name.trim();
  const amount = parseAmount(form.amount, form.currency);
  const { fields, errors: found } = readSchedule(schedule.value);
  if (!name) found.name = ["Enter a name."];
  if (!amount) {
    found.amount = [form.currency === "NPR" ? "Enter whole rupees, such as 1200." : "Enter dollars, such as 15.99."];
  }
  if (!form.categoryId) found.categoryId = ["Choose a category."];
  errors.value = found;
  message.value = "";
  if (!name || !amount || !fields || !form.categoryId) return;

  const input = {
    name,
    amount,
    ...fields,
    currency: form.currency,
    accountId: form.accountId || null,
    categoryId: form.categoryId,
    color: form.color,
    note: form.note.trim(),
    archived: props.subscription?.archived ?? false,
  };
  isBusy.value = true;
  try {
    if (props.subscription) await money.update("subscriptions", props.subscription.id, input);
    else await money.add("subscriptions", input);
    isOpen.value = false;
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="subscription ? 'Edit subscription' : 'Add subscription'">
    <form class="mt-5 space-y-5" novalidate @submit.prevent="save">
      <FormField
        v-model="form.name"
        label="Name"
        placeholder="Netflix"
        autocomplete="off"
        :maxlength="100"
        :error="errors.name?.[0]"
      />
      <SegmentedField
        :model-value="form.currency"
        label="Currency"
        :options="CURRENCIES"
        @update:model-value="changeCurrency"
      />
      <FormField
        v-model="form.amount"
        label="Amount"
        :prefix="form.currency === 'USD' ? '$' : 'Rs'"
        :placeholder="form.currency === 'USD' ? '0.00' : '0'"
        :inputmode="form.currency === 'USD' ? 'decimal' : 'numeric'"
        autocomplete="off"
        hint="Filled in when you renew. You can change it then."
        :error="errors.amount?.[0]"
      />
      <ScheduleFields v-model="schedule" date-label="Renews on" :errors="errors" />
      <SelectField v-model="form.accountId" label="Usually paid from" :options="accountOptions" />
      <SelectField
        v-model="form.categoryId"
        label="Category"
        :options="categoryOptions"
        :error="errors.categoryId?.[0]"
      />
      <ColorField v-model="form.color" />
      <FormField v-model="form.note" label="Note (optional)" autocomplete="off" :maxlength="500" />
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <div class="modal-actions">
        <AppButton type="submit" class="flex-1" :loading="isBusy">Save</AppButton>
      </div>
    </form>
  </Modal>
</template>
