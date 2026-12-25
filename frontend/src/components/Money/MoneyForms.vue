<script setup lang="ts">
import AccountForm from "@/components/Money/Accounts/AccountForm.vue";
import PersonForm from "@/components/Money/People/PersonForm.vue";
import RenewForm from "@/components/Money/Subscriptions/RenewForm.vue";
import SubscriptionForm from "@/components/Money/Subscriptions/SubscriptionForm.vue";
import CorrectionForm from "@/components/Money/Transactions/CorrectionForm.vue";
import TransactionForm from "@/components/Money/Transactions/TransactionForm.vue";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

const forms = useMoneyFormsStore();
</script>

<template>
  <TransactionForm v-model="forms.isTransactionOpen" :transaction="forms.transaction" :preset="forms.preset" />
  <AccountForm v-model="forms.isAccountOpen" :account="forms.account" />
  <PersonForm v-model="forms.isPersonOpen" :person="forms.person" />
  <SubscriptionForm v-model="forms.isSubscriptionOpen" :subscription="forms.subscription" />
  <RenewForm v-model="forms.isRenewOpen" :subscription="forms.renewed" />
  <CorrectionForm v-model="forms.isCorrectionOpen" :subject="forms.corrected" />
</template>
