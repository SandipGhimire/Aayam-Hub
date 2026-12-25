<script setup lang="ts">
import { Copy, Trash2, UserPlus } from "@lucide/vue";
import { computed, reactive, ref, shallowRef, watch } from "vue";

import PersonForm from "@/components/Money/People/PersonForm.vue";
import { categoryIcon } from "@/core/app/moneyIcons";
import { findNegativeAccount, inRupees } from "@/core/lib/money";
import {
  amountCurrency,
  canLoadFrom,
  isExchange,
  isLoan,
  needsPrice,
  rateFromTotal,
  readTransaction,
  type FormType,
  type TransactionForm,
  type TransactionInput,
} from "@/core/lib/transactionForm";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { MoneyTransaction } from "@/core/types/money/money.type";
import { amountToText, formatAmount, formatPrice, parseAmount, parsePrice } from "@/core/utils/amount.util";
import { today } from "@/core/utils/date.util";
import { errorMessage } from "@/core/utils/error.util";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useToastStore } from "@/stores/App/toast.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import type { Preset } from "@/stores/Money/moneyForms.store";

/** Adds a transaction when none is given. */
const props = defineProps<{ transaction: MoneyTransaction | null; preset: Preset }>();
const isOpen = defineModel<boolean>({ required: true });

const TYPES = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "contra", label: "Contra" },
  { value: "give", label: "Give" },
  { value: "take", label: "Take" },
] as const;
const PAID = [
  { value: "paid", label: "Paid" },
  { value: "unpaid", label: "Not paid yet" },
] as const;
const HINTS: Partial<Record<FormType, string>> = {
  contra: "Between your own accounts. Never income or expense.",
  give: "You lend money, or pay back what you owe.",
  take: "You collect money, or borrow it.",
};

const money = useMoneyStore();
const confirm = useConfirmStore();
const toast = useToastStore();

const form = reactive<TransactionForm>({
  type: "expense",
  date: today(),
  isUnpaid: false,
  personId: "",
  accountId: "",
  amount: "",
  rupees: "",
  toAccountId: "",
  price: "",
  charge: "",
  chargeFrom: "account",
  categoryId: "",
  note: "",
});
const errors = ref<FieldErrors>({});
const message = ref("");
const isBusy = ref(false);
const isAddingPerson = ref(false);
/** Which exchange field the user typed last, so changing dollars recalculates the other. */
const lastExchangeInput = ref<"rupees" | "price">("rupees");
/** The transaction that is changed. `null` for a new one, also when it started as a copy. */
const edited = shallowRef<MoneyTransaction | null>(null);

const isCorrection = computed(() => edited.value?.type === "correction");
const hasCategory = computed(() => form.type === "income" || form.type === "expense");
const isUnpaid = computed(() => hasCategory.value && form.isUnpaid);
const hasPerson = computed(() => isUnpaid.value || isLoan(form.type));

const sides = computed(() => ({
  account: isUnpaid.value ? undefined : money.accounts.get(form.accountId),
  target: money.accounts.get(form.toAccountId),
}));
const isContra = computed(() => form.type === "contra");
const exchange = computed(() => isExchange(form.type, sides.value));
/** Rupees of a bank become dollars. */
const isLoad = computed(() => exchange.value && sides.value.target?.currency === "USD");
const hasPrice = computed(() => needsPrice(form.type, sides.value));
const currency = computed(() => amountCurrency(form.type, sides.value));
const isDollars = computed(() => currency.value === "USD");
const chargeCurrency = computed(
  () => (form.chargeFrom === "account" ? sides.value.account : sides.value.target)?.currency ?? "NPR",
);

/** Archived accounts and categories only show when the transaction already uses them. */
const accountOptions = computed(() =>
  money.data.accounts
    .filter(({ id, archived }) => !archived || id === edited.value?.accountId || id === edited.value?.toAccountId)
    .map(({ id, name, currency }) => ({
      value: id,
      label: money.areAmountsHidden
        ? name
        : `${name} (${money.show(money.ledger.accounts.get(id)?.balance ?? 0, currency)})`,
    })),
);
/** Only banks when dollars are loaded, and whatever the transaction already has. */
const sourceOptions = computed(() => {
  if (!isContra.value || sides.value.target?.currency !== "USD") return accountOptions.value;
  return accountOptions.value.filter(({ value }) => {
    const account = money.accounts.get(value);
    return value === edited.value?.accountId || (account !== undefined && canLoadFrom(account));
  });
});
const targetOptions = computed(() => accountOptions.value.filter(({ value }) => value !== form.accountId));
const personOptions = computed(() => [
  { value: "", label: "Choose a person" },
  ...money.data.people
    .filter(({ id, archived }) => !archived || id === edited.value?.personId)
    .map(({ id, name }) => ({ value: id, label: name }))
    .sort((a, b) => a.label.localeCompare(b.label)),
]);
const categories = computed(() =>
  money.data.categories.filter(
    ({ id, kind, archived }) => kind === form.type && (!archived || id === edited.value?.categoryId),
  ),
);
const chargeOptions = computed(() => [
  { value: "account" as const, label: sides.value.account?.name ?? "" },
  { value: "toAccount" as const, label: sides.value.target?.name ?? "" },
]);

/** What saving would do. `null` while something is missing. */
const result = computed(() => readTransaction(form, sides.value, edited.value).input ?? null);

/** What the loaded or sold dollars come to, before a charge. */
const exchanged = computed(() => {
  if (!exchange.value || !result.value) return null;
  const { amount, toAmount, price } = result.value;
  const [rupees, cents] = isLoad.value ? [amount, toAmount ?? 0] : [toAmount ?? 0, amount];
  return { label: `${formatAmount(cents, "USD")} at Rs ${formatPrice(price ?? 0)}`, amount: formatAmount(rupees, "NPR") };
});

/** Both sides of a contra, to compare with the bank's message. */
const effects = computed(() => {
  const { account, target } = sides.value;
  if (!isContra.value || !result.value || !account || !target) return [];
  const { amount, toAmount, charge, chargeFrom } = result.value;
  const taken = amount + (chargeFrom === "account" ? charge : 0);
  const arrived = (toAmount ?? 0) - (chargeFrom === "toAccount" ? charge : 0);
  return [
    { label: `${account.name} goes down by`, amount: formatAmount(taken, account.currency) },
    { label: `${target.name} goes up by`, amount: formatAmount(arrived, target.currency) },
  ];
});

/** The account of the newest transaction of a type, because that is probably the one again. */
function usualAccount(type: FormType, side: "accountId" | "toAccountId"): string {
  let newest: MoneyTransaction | undefined;
  for (const item of money.data.transactions) {
    const isOpenAccount = money.accounts.get(item[side] ?? "")?.archived === false;
    if (item.type === type && isOpenAccount && (!newest || item.createdAt > newest.createdAt)) newest = item;
  }
  return newest?.[side] ?? "";
}

function chooseAccounts(type: FormType): void {
  const [first] = money.openAccounts;
  form.accountId = usualAccount(type, "accountId") || (first?.id ?? "");
  const usual = usualAccount(type, "toAccountId");
  form.toAccountId =
    usual && usual !== form.accountId ? usual : (money.openAccounts.find(({ id }) => id !== form.accountId)?.id ?? "");
  if (type === "contra") useBankForLoad();
}

function syncChargeSide(): void {
  if (form.charge.trim()) return;
  form.chargeFrom =
    exchange.value && sides.value.account?.currency === "USD" && sides.value.target?.currency === "NPR"
      ? "toAccount"
      : "account";
}

function onAmountInput(value: string): void {
  form.amount = value;
  if (!exchange.value) return;
  const cents = parseAmount(value, "USD");
  if (!cents) return;
  if (lastExchangeInput.value === "rupees") {
    const rupees = parseAmount(form.rupees ?? "", "NPR");
    if (rupees) form.price = formatPrice(rateFromTotal(rupees, cents));
  } else {
    const price = parsePrice(form.price);
    if (price) form.rupees = amountToText(inRupees(cents, price), "NPR");
  }
}

function onRupeesInput(value: string): void {
  lastExchangeInput.value = "rupees";
  form.rupees = value;
  if (!value.trim()) {
    form.price = "";
    return;
  }
  const cents = parseAmount(form.amount, "USD");
  const rupees = parseAmount(value, "NPR");
  if (cents && rupees) form.price = formatPrice(rateFromTotal(rupees, cents));
}

function onPriceInput(value: string): void {
  lastExchangeInput.value = "price";
  form.price = value;
  if (!exchange.value) return;
  if (!value.trim()) {
    form.rupees = "";
    return;
  }
  const cents = parseAmount(form.amount, "USD");
  const price = parsePrice(value);
  if (cents && price) form.rupees = amountToText(inRupees(cents, price), "NPR");
}

function fill(transaction: MoneyTransaction | null): void {
  const { type = "expense", accountId, toAccountId, personId = "" } = props.preset;
  Object.assign(form, {
    type,
    personId,
    date: today(),
    amount: "",
    rupees: "",
    price: "",
    charge: "",
    categoryId: "",
    note: "",
  });
  form.chargeFrom = "account";
  form.isUnpaid = false;
  lastExchangeInput.value = "rupees";
  if (!transaction) {
    chooseAccounts(type);
    if (accountId) changeAccount(accountId);
    if (toAccountId) changeTarget(toAccountId);
    syncChargeSide();
    return;
  }

  form.date = transaction.date;
  form.note = transaction.note;
  // Of a correction, only the date and note can change.
  if (transaction.type === "correction") return;
  form.type = transaction.type;
  form.personId = transaction.personId ?? "";
  form.accountId = transaction.accountId ?? "";
  form.isUnpaid = transaction.accountId === null;
  if (form.isUnpaid) form.accountId = usualAccount(form.type, "accountId") || (money.openAccounts[0]?.id ?? "");
  form.toAccountId = transaction.toAccountId ?? "";
  form.categoryId = transaction.categoryId ?? "";
  form.price = transaction.price === null ? "" : formatPrice(transaction.price);
  form.chargeFrom = transaction.chargeFrom ?? "account";
  // An exchange is always typed in dollars.
  form.amount = amountToText((isLoad.value ? transaction.toAmount : transaction.amount) ?? 0, currency.value);
  if (exchange.value) {
    form.rupees = amountToText((isLoad.value ? transaction.amount : transaction.toAmount) ?? 0, "NPR");
  }
  if (transaction.charge > 0) form.charge = amountToText(transaction.charge, chargeCurrency.value);
}

watch(isOpen, (open) => {
  if (!open) return;
  edited.value = props.transaction;
  fill(props.transaction);
  errors.value = {};
  message.value = "";
});

/** Turns the form into a new transaction of today with the same details. The rate must be typed again. */
function copy(): void {
  edited.value = null;
  form.date = today();
  form.price = "";
  form.rupees = "";
  errors.value = {};
}

function changeType(type: FormType): void {
  form.type = type;
  form.categoryId = "";
  errors.value = {};
  if (!edited.value) {
    chooseAccounts(type);
    if (props.preset.accountId) changeAccount(props.preset.accountId);
    if (props.preset.toAccountId) changeTarget(props.preset.toAccountId);
    syncChargeSide();
  } else if (type === "contra" && !form.toAccountId) {
    form.toAccountId = targetOptions.value[0]?.value ?? "";
    syncChargeSide();
  }
}

/** Choosing the other side's account swaps the two. */
function changeAccount(accountId: string): void {
  if (accountId === form.toAccountId) form.toAccountId = form.accountId;
  form.accountId = accountId;
  useBankForLoad();
  syncChargeSide();
}

function changeTarget(accountId: string): void {
  if (accountId === form.accountId) form.accountId = form.toAccountId;
  form.toAccountId = accountId;
  useBankForLoad();
  syncChargeSide();
}

/** Moves a load to the bank of the last one when it would come out of something else, such as cash. */
function useBankForLoad(): void {
  if (sourceOptions.value.some(({ value }) => value === form.accountId && value !== form.toAccountId)) return;
  const banks = sourceOptions.value.filter(
    ({ value }) => value !== form.toAccountId && money.accounts.get(value)?.currency === "NPR",
  );
  const loads = money.newestFirst.filter(({ type, toAccountId }) => type === "contra" && toAccountId === form.toAccountId);
  const usual = loads.find(({ accountId }) => banks.some(({ value }) => value === accountId))?.accountId;
  form.accountId = usual ?? banks[0]?.value ?? "";
}

async function save(): Promise<void> {
  if (isBusy.value) return;
  message.value = "";
  let input: Partial<TransactionInput> | undefined = { date: form.date, note: form.note.trim() };
  if (!isCorrection.value) {
    const read = readTransaction(form, sides.value, edited.value);
    errors.value = read.errors ?? {};
    input = read.input;
  }
  if (!input) return;

  const candidate: MoneyTransaction = edited.value
    ? { ...edited.value, ...input }
    : { ...(input as TransactionInput), id: "__new__", createdAt: Number.MAX_SAFE_INTEGER };
  const others = edited.value ? money.data.transactions.filter((item) => item.id !== edited.value!.id) : money.data.transactions;
  const negative = findNegativeAccount(
    { accounts: money.data.accounts, transactions: [...others, candidate] },
    [edited.value?.accountId, edited.value?.toAccountId, candidate.accountId, candidate.toAccountId],
  );
  if (negative) {
    const text = `${negative.name} does not have enough balance.`;
    if (isCorrection.value) message.value = text;
    else errors.value = { ...errors.value, amount: [text] };
    return;
  }

  isBusy.value = true;
  try {
    if (edited.value) await money.update("transactions", edited.value.id, input);
    else await money.add("transactions", input as TransactionInput);
    isOpen.value = false;
    toast.show(edited.value ? "Changes saved." : "Transaction added.");
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}

async function remove(): Promise<void> {
  if (!edited.value || isBusy.value) return;
  message.value = "";
  const negative = findNegativeAccount(
    {
      accounts: money.data.accounts,
      transactions: money.data.transactions.filter((item) => item.id !== edited.value!.id),
    },
    [edited.value.accountId, edited.value.toAccountId],
  );
  if (negative) {
    message.value = `${negative.name} would go below zero without this transaction.`;
    return;
  }
  const isSure = await confirm.ask({
    title: "Delete this transaction?",
    text: "The balances change as if it never happened. This can't be undone.",
    action: "Delete transaction",
  });
  if (!isSure || isBusy.value || !edited.value) return;
  isBusy.value = true;
  try {
    await money.remove("transactions", edited.value.id);
    isOpen.value = false;
    toast.show("Transaction deleted.");
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="edited ? 'Edit transaction' : 'Add transaction'">
    <form class="mt-4 space-y-5" novalidate @submit.prevent="save">
      <template v-if="!isCorrection">
        <div>
          <SegmentedField
            :model-value="form.type"
            label="Type"
            is-label-hidden
            :options="TYPES"
            @update:model-value="changeType"
          />
          <p v-if="HINTS[form.type]" class="mt-2 text-sm text-ash">{{ HINTS[form.type] }}</p>
        </div>

        <div class="grid gap-3" :class="hasPrice ? 'grid-cols-2' : 'grid-cols-1'">
          <FormField
            :model-value="form.amount"
            :label="isLoad ? 'Dollars loaded' : exchange ? 'Dollars' : 'Amount'"
            :prefix="isDollars ? '$' : 'Rs'"
            :placeholder="isDollars ? '0.00' : '0'"
            :inputmode="isDollars ? 'decimal' : 'numeric'"
            autocomplete="off"
            :error="errors.amount?.[0]"
            @update:model-value="onAmountInput"
          />
          <FormField
            v-if="exchange"
            :model-value="form.rupees ?? ''"
            :label="isLoad ? 'Total cost' : 'Converted amount'"
            prefix="Rs"
            placeholder="0"
            inputmode="numeric"
            autocomplete="off"
            :error="errors.rupees?.[0]"
            @update:model-value="onRupeesInput"
          />
          <!-- Always empty at first, because the rate is different every day. -->
          <FormField
            v-if="hasPrice"
            :model-value="form.price"
            :class="{ 'col-span-2': exchange }"
            label="Rate per dollar"
            prefix="Rs"
            placeholder="0.00"
            inputmode="decimal"
            autocomplete="off"
            :error="errors.price?.[0]"
            @update:model-value="onPriceInput"
          />
        </div>

        <SegmentedField
          v-if="hasCategory"
          :model-value="form.isUnpaid ? 'unpaid' : 'paid'"
          label="Paid"
          is-label-hidden
          :options="PAID"
          @update:model-value="form.isUnpaid = $event === 'unpaid'"
        />

        <div v-if="hasPerson" class="flex items-end gap-2">
          <SelectField
            v-model="form.personId"
            class="min-w-0 flex-1"
            :label="form.type === 'expense' ? 'Who you owe' : form.type === 'income' ? 'Who owes you' : 'Person'"
            :options="personOptions"
            :error="errors.personId?.[0]"
          />
          <AppButton
            variant="secondary"
            aria-label="Add person"
            title="Add person"
            class="h-12.5 shrink-0"
            :class="{ 'mb-6.5': errors.personId }"
            @click="isAddingPerson = true"
          >
            <UserPlus :size="18" />
          </AppButton>
        </div>

        <div v-if="!isUnpaid" class="grid grid-cols-1 gap-5 sm:gap-3" :class="{ 'sm:grid-cols-2': isContra }">
          <SelectField
            :model-value="form.accountId"
            :label="isContra ? 'From' : form.type === 'income' || form.type === 'take' ? 'To account' : 'From account'"
            :options="sourceOptions"
            :error="errors.accountId?.[0]"
            @update:model-value="changeAccount"
          />
          <SelectField
            v-if="isContra"
            :model-value="form.toAccountId"
            label="To"
            :options="targetOptions"
            :error="errors.toAccountId?.[0]"
            @update:model-value="changeTarget"
          />
        </div>
        <p v-if="isContra && sourceOptions.length === 0" class="text-sm text-warning">
          Dollars are loaded from a bank. Add a bank account first.
        </p>

        <template v-if="isContra">
          <FormField
            v-model="form.charge"
            label="Charge (optional)"
            :prefix="chargeCurrency === 'USD' ? '$' : 'Rs'"
            placeholder="0"
            :inputmode="chargeCurrency === 'USD' ? 'decimal' : 'numeric'"
            autocomplete="off"
            :error="errors.charge?.[0]"
          />
          <SegmentedField
            v-if="form.charge.trim()"
            v-model="form.chargeFrom"
            label="Charge taken from"
            :options="chargeOptions"
          />
        </template>

        <fieldset v-if="hasCategory">
          <legend class="mb-2 text-sm font-medium">Category</legend>
          <div class="flex flex-wrap gap-2">
            <label
              v-for="category in categories"
              :key="category.id"
              class="relative flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line px-3.5 text-sm font-medium text-ash transition-colors hover:text-paper has-checked:border-signal has-checked:bg-surface has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-signal"
            >
              <input v-model="form.categoryId" type="radio" name="category" :value="category.id" class="sr-only" />
              <component :is="categoryIcon(category.icon)" :size="16" :style="{ color: category.color }" />
              {{ category.name }}
            </label>
          </div>
          <p v-if="errors.categoryId" class="mt-1.5 text-sm text-danger">{{ errors.categoryId[0] }}</p>
        </fieldset>
      </template>
      <p v-else class="text-sm text-ash">
        A correction. Only its date and note can change. To undo it, delete it.
      </p>

      <DateField :model-value="form.date" label="Date" @update:model-value="form.date = $event ?? form.date" />
      <FormField v-model="form.note" label="Note (optional)" autocomplete="off" :maxlength="500" />

      <dl v-if="effects.length > 0" class="space-y-1 rounded-lg bg-surface px-4 py-3 text-sm">
        <div v-if="exchanged" class="flex justify-between gap-4 border-b border-line pb-2">
          <dt class="min-w-0 truncate text-ash">{{ exchanged.label }}</dt>
          <dd class="shrink-0 font-medium tabular-nums">{{ exchanged.amount }}</dd>
        </div>
        <div v-for="effect in effects" :key="effect.label" class="flex justify-between gap-4">
          <dt class="min-w-0 truncate text-ash">{{ effect.label }}</dt>
          <dd class="shrink-0 font-medium tabular-nums">{{ effect.amount }}</dd>
        </div>
      </dl>
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <div class="modal-actions">
        <template v-if="edited">
          <AppButton variant="danger" aria-label="Delete" title="Delete" :disabled="isBusy" @click="remove">
            <Trash2 :size="18" />
          </AppButton>
          <AppButton v-if="!isCorrection" variant="secondary" aria-label="Copy" title="Copy" @click="copy">
            <Copy :size="18" />
          </AppButton>
        </template>
        <AppButton type="submit" class="flex-1" :loading="isBusy">Save</AppButton>
      </div>
    </form>
  </Modal>
  <!-- Outside the form above, because a form can't contain another one. -->
  <PersonForm v-model="isAddingPerson" :person="null" @added="form.personId = $event" />
</template>
