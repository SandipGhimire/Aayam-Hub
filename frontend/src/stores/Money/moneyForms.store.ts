import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";

import type { FormType } from "@/core/lib/transactionForm";
import type { MoneyAccount, MoneyPerson, MoneySubscription, MoneyTransaction } from "@/core/types/money/money.type";

/** What the form starts with. */
export interface Preset {
  type?: FormType;
  accountId?: string;
  toAccountId?: string;
  personId?: string;
}

/** The sheets that every Money page and the home page can open. `components/Money/MoneyForms.vue` shows them. */
export const useMoneyFormsStore = defineStore("moneyForms", () => {
  const isTransactionOpen = ref(false);
  const transaction = shallowRef<MoneyTransaction | null>(null);
  const preset = shallowRef<Preset>({});

  const isPersonOpen = ref(false);
  const person = shallowRef<MoneyPerson | null>(null);
  const isAccountOpen = ref(false);
  const account = shallowRef<MoneyAccount | null>(null);

  const isSubscriptionOpen = ref(false);
  const subscription = shallowRef<MoneySubscription | null>(null);
  const isRenewOpen = ref(false);
  const renewed = shallowRef<MoneySubscription | null>(null);

  const isCorrectionOpen = ref(false);
  /** The account or person whose real balance is typed. */
  const corrected = shallowRef<MoneyAccount | MoneyPerson | null>(null);

  function addTransaction(start: Preset = {}): void {
    transaction.value = null;
    preset.value = start;
    isTransactionOpen.value = true;
  }

  function editTransaction(item: MoneyTransaction): void {
    transaction.value = item;
    preset.value = {};
    isTransactionOpen.value = true;
  }

  function openPerson(item: MoneyPerson | null): void {
    person.value = item;
    isPersonOpen.value = true;
  }

  function openAccount(item: MoneyAccount | null): void {
    account.value = item;
    isAccountOpen.value = true;
  }

  function openSubscription(item: MoneySubscription | null): void {
    subscription.value = item;
    isSubscriptionOpen.value = true;
  }

  function renew(item: MoneySubscription): void {
    renewed.value = item;
    isRenewOpen.value = true;
  }

  function correct(item: MoneyAccount | MoneyPerson): void {
    corrected.value = item;
    isCorrectionOpen.value = true;
  }

  return {
    isTransactionOpen,
    transaction,
    preset,
    isPersonOpen,
    person,
    isAccountOpen,
    account,
    isSubscriptionOpen,
    subscription,
    isRenewOpen,
    renewed,
    isCorrectionOpen,
    corrected,
    addTransaction,
    editTransaction,
    openPerson,
    openAccount,
    openSubscription,
    renew,
    correct,
  };
});
