<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

import { findNegativeAccount } from "@/core/lib/money";
import { nextRenewal, readCycle, readSchedule, scheduleOf, type Schedule } from "@/core/lib/subscriptions";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { MoneySubscription } from "@/core/types/money/money.type";
import { amountToText, formatAmount, parseAmount } from "@/core/utils/amount.util";
import { addDays, formatDate, today } from "@/core/utils/date.util";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import ScheduleFields from "./ScheduleFields.vue";

/** Adds the payment as an expense, and sets when the subscription renews again. */
const props = defineProps<{ subscription: MoneySubscription | null }>();
const isOpen = defineModel<boolean>({ required: true });

const money = useMoneyStore();
const toast = useToastStore();

const form = reactive({ amount: "", hasExpense: true, accountId: "", paidOn: today(), keepsAmount: true });
const schedule = ref<Schedule | null>(null);
const errors = ref<FieldErrors>({});
const message = ref("");
const isBusy = ref(false);

const currency = computed(() => props.subscription?.currency ?? "NPR");
const amount = computed(() => parseAmount(form.amount, currency.value));
const isNewAmount = computed(() => !!amount.value && amount.value !== props.subscription?.amount);

const accountOptions = computed(() =>
  money.data.accounts
    .filter(({ id, archived }) => !archived || id === props.subscription?.accountId)
    .filter((account) => account.currency === currency.value)
    .map(({ id, name }) => ({ value: id, label: name })),
);

/** The next date for how often it renews, and the reminder on its usual day again. */
function plan(): void {
  const { subscription } = props;
  const cycle = schedule.value && readCycle(schedule.value);
  if (!subscription || !schedule.value || !cycle) return;
  schedule.value.renewDate = nextRenewal(subscription.renewDate, form.paidOn, cycle);
  schedule.value.ownAlertDate = null;
}

watch(isOpen, (open) => {
  const { subscription } = props;
  if (!open || !subscription) return;
  const options = accountOptions.value;
  const usual = options.find(({ value }) => value === subscription.accountId) ?? options[0];
  Object.assign(form, {
    amount: amountToText(subscription.amount, subscription.currency),
    hasExpense: options.length > 0,
    accountId: usual?.value ?? "",
    paidOn: today(),
    keepsAmount: true,
  });
  const { renewDate, remindDays } = subscription;
  schedule.value = scheduleOf({ ...subscription, alertDate: addDays(renewDate, -remindDays) });
  plan();
  errors.value = {};
  message.value = "";
});

watch(() => [schedule.value?.cycleCount, schedule.value?.cycleUnit, form.paidOn], plan);

async function save(): Promise<void> {
  const { subscription } = props;
  if (!subscription || !schedule.value || isBusy.value) return;
  const { fields, errors: found } = readSchedule(schedule.value);
  if (!amount.value) {
    found.amount = [currency.value === "NPR" ? "Enter whole rupees, such as 1200." : "Enter dollars, such as 15.99."];
  }
  if (form.hasExpense && !form.accountId) found.accountId = ["Choose an account."];
  if (form.hasExpense && amount.value && form.accountId) {
    const negative = findNegativeAccount(
      {
        accounts: money.data.accounts,
        transactions: [
          ...money.data.transactions,
          {
            id: "__new__",
            type: "expense",
            date: form.paidOn,
            accountId: form.accountId,
            amount: amount.value,
            toAccountId: null,
            toAmount: null,
            charge: 0,
            chargeFrom: null,
            price: null,
            personId: null,
            categoryId: subscription.categoryId,
            subscriptionId: subscription.id,
            note: "",
            createdAt: Number.MAX_SAFE_INTEGER,
          },
        ],
      },
      [form.accountId],
    );
    if (negative) found.amount = [`${negative.name} does not have enough balance.`];
  }
  errors.value = found;
  message.value = "";
  if (!fields || !amount.value || found.accountId || found.amount) return;

  const payment = form.hasExpense ? { amount: amount.value, accountId: form.accountId, date: form.paidOn } : null;
  isBusy.value = true;
  try {
    await money.renew(subscription, payment, {
      ...fields,
      ...(form.keepsAmount && { amount: amount.value }),
      ...(payment && { accountId: payment.accountId }),
    });
    isOpen.value = false;
    toast.show(`${subscription.name} renews next on ${formatDate(fields.renewDate)}.`);
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="`Renew ${subscription?.name ?? ''}`">
    <form v-if="subscription && schedule" class="mt-5 space-y-5" novalidate @submit.prevent="save">
      <div>
        <FormField
          v-model="form.amount"
          label="Amount"
          :prefix="currency === 'USD' ? '$' : 'Rs'"
          :inputmode="currency === 'USD' ? 'decimal' : 'numeric'"
          autocomplete="off"
          :error="errors.amount?.[0]"
        />
        <div v-if="isNewAmount" class="mt-3 flex items-center justify-between gap-4 text-sm">
          <span>
            Use this amount next time
            <span class="block text-ash">It was {{ formatAmount(subscription.amount, currency) }}.</span>
          </span>
          <ToggleSwitch
            label="Use this amount next time"
            :checked="form.keepsAmount"
            @toggle="form.keepsAmount = !form.keepsAmount"
          />
        </div>
      </div>
      <DateField
        :model-value="form.paidOn"
        label="Paid on"
        @update:model-value="form.paidOn = $event ?? form.paidOn"
      />
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-4 text-sm">
          <span>
            Add it as an expense
            <span class="block text-ash">
              {{
                accountOptions.length > 0
                  ? "Turn this off when you have added it already."
                  : `You have no ${currency === "USD" ? "dollar" : "rupee"} account to pay from.`
              }}
            </span>
          </span>
          <ToggleSwitch
            label="Add it as an expense"
            :checked="form.hasExpense"
            :disabled="accountOptions.length === 0"
            @toggle="form.hasExpense = !form.hasExpense"
          />
        </div>
        <SelectField
          v-if="form.hasExpense"
          v-model="form.accountId"
          label="Paid from"
          :options="accountOptions"
          :error="errors.accountId?.[0]"
        />
      </div>
      <div class="border-t border-line pt-5">
        <h3 class="mb-4 font-semibold">Next time</h3>
        <ScheduleFields v-model="schedule" date-label="Renews on" :errors="errors" />
      </div>
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <div class="modal-actions">
        <AppButton type="submit" class="flex-1" :loading="isBusy">Renew</AppButton>
      </div>
    </form>
  </Modal>
</template>
