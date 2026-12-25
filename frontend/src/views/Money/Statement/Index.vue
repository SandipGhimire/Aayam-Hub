<script setup lang="ts">
import { Archive, ArchiveRestore, ArrowLeft, DollarSign, Pencil, Phone, ReceiptText, Scale, Trash2, UserX } from "@lucide/vue";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import Amount from "@/components/Money/Amount.vue";
import { statementOf } from "@/core/lib/money";
import { describeTransaction, directionOf } from "@/core/lib/moneyText";
import type { MenuItem } from "@/core/types/app/menu.type";
import { formatDate, formatNumericDate, type DateRange } from "@/core/utils/date.util";
import { formatPrice } from "@/core/utils/amount.util";
import { useConfirmStore } from "@/stores/App/confirm.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";

/** The statement of an account or a person, with the balance after every transaction. */
const PAGE = 100;
/** The same colours as in the other lists of transactions. */
const STYLES = { in: "text-success", out: "text-danger", none: "" };

const route = useRoute();
const router = useRouter();
const money = useMoneyStore();
const forms = useMoneyFormsStore();
const confirm = useConfirmStore();

const id = String(route.params.id);
const isPerson = route.name === "money.person";
const list = isPerson ? "people" : "accounts";
const back = isPerson ? { name: "money.people", label: "People" } : { name: "money.manage", label: "Accounts" };

const person = computed(() => (isPerson ? money.people.get(id) : undefined));
const account = computed(() => (isPerson ? undefined : money.accounts.get(id)));
const subject = computed(() => person.value ?? account.value);
const currency = computed(() => account.value?.currency ?? "NPR");
const balance = computed(() =>
  isPerson ? (money.ledger.people.get(id) ?? 0) : (money.ledger.accounts.get(id)?.balance ?? 0),
);
const balanceLabel = computed(() => {
  if (!isPerson) return "Balance";
  return balance.value > 0 ? "To collect" : balance.value < 0 ? "To give" : "Settled";
});

const period = ref<DateRange | null>(null);
const shownCount = ref(PAGE);
const statement = computed(() => subject.value && statementOf(money.ledger, subject.value, period.value ?? undefined));
/** The newest first, as in the history. */
const rows = computed(() =>
  [...(statement.value?.rows ?? [])].reverse().map((row) => ({
    ...row,
    ...describeTransaction(row.transaction, money, id),
    style: STYLES[directionOf(row.transaction) ?? "none"],
    details: [row.transaction.price === null ? "" : `Rs ${formatPrice(row.transaction.price)} per dollar`, row.transaction.note]
      .filter(Boolean)
      .join(" · "),
    debit: Math.max(row.change, 0),
    credit: Math.max(-row.change, 0),
  })),
);
const totals = computed(() => [
  { label: "Opening", amount: statement.value?.opening ?? 0 },
  { label: "Dr", amount: statement.value?.debit ?? 0 },
  { label: "Cr", amount: statement.value?.credit ?? 0 },
  { label: "Closing", amount: statement.value?.closing ?? 0 },
]);

function edit(): void {
  if (person.value) forms.openPerson(person.value);
  else if (account.value) forms.openAccount(account.value);
}

async function remove(): Promise<void> {
  const isSure = await confirm.ask({
    title: `Delete ${subject.value?.name}?`,
    text: "Nothing refers to it, so no other balance changes. This can't be undone.",
    action: "Delete",
  });
  if (!isSure) return;
  await router.replace({ name: back.name });
  await money.remove(list, id);
}

const menu = computed<MenuItem[]>(() => [
  { label: "Edit", icon: Pencil, action: edit },
  { label: "Correct the balance", icon: Scale, action: () => subject.value && forms.correct(subject.value) },
  {
    label: subject.value?.archived ? "Use again" : "Archive",
    icon: subject.value?.archived ? ArchiveRestore : Archive,
    action: () => void money.update(list, id, { archived: !subject.value?.archived }),
  },
  { label: "Delete", icon: Trash2, isDanger: true, isDisabled: money.isUsed(id), action: () => void remove() },
]);
</script>

<template>
  <div>
    <RouterLink
      :to="{ name: back.name }"
      class="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-ash transition-colors hover:text-paper"
    >
      <ArrowLeft :size="18" />
      {{ back.label }}
    </RouterLink>

    <EmptyState v-if="!subject" :icon="UserX" title="Not found" text="It may have been deleted on another device." />
    <div v-else class="mt-2 space-y-5">
      <section class="rounded-xl border border-line bg-panel p-5">
        <div class="flex items-start gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="text-lg font-semibold break-words">{{ subject.name }}</h2>
            <p class="mt-3 text-sm text-ash">{{ balanceLabel }}</p>
            <p class="mt-0.5 text-3xl font-semibold tracking-tight break-words">
              <Amount :value="isPerson ? Math.abs(balance) : balance" :currency="currency" />
            </p>
            <p v-if="currency === 'USD'" class="mt-1 text-sm text-ash">
              <template v-if="balance > 0 && (money.ledger.accounts.get(id)?.value ?? 0) === 0">
                No NPR rate set yet — valued when converted
              </template>
              <template v-else>
                Cost you <Amount :value="money.ledger.accounts.get(id)?.value ?? 0" /> with charges
              </template>
            </p>
            <p v-if="person?.dueDate" class="mt-1 text-sm text-ash">Due {{ formatDate(person.dueDate) }}</p>
            <a
              v-if="person?.phone"
              :href="`tel:${person.phone.replace(/[^+\d]/g, '')}`"
              class="mt-2 inline-flex min-h-9 items-center gap-2 text-sm font-medium text-signal"
            >
              <Phone :size="16" />
              {{ person.phone }}
            </a>
            <p v-if="person?.note" class="mt-1 text-sm break-words text-ash">{{ person.note }}</p>
          </div>
          <ActionMenu class="-mt-2 -mr-3" :label="`Actions for ${subject.name}`" :items="menu" />
        </div>
        <div v-if="isPerson" class="mt-5 grid grid-cols-2 gap-3 sm:max-w-sm">
          <AppButton variant="secondary" @click="forms.addTransaction({ type: 'give', personId: id })">Give</AppButton>
          <AppButton variant="secondary" @click="forms.addTransaction({ type: 'take', personId: id })">Take</AppButton>
        </div>
        <AppButton
          v-else-if="currency === 'USD' && !subject.archived"
          variant="secondary"
          class="mt-5 w-full sm:w-auto"
          @click="forms.addTransaction({ type: 'contra', toAccountId: id })"
        >
          <DollarSign :size="18" />
          Load dollars
        </AppButton>
      </section>

      <DateRangeField v-model="period" label="Period" class="sm:max-w-sm" />

      <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        <div v-for="item in totals" :key="item.label" class="bg-panel px-4 py-3">
          <dt class="text-sm text-ash">{{ item.label }}</dt>
          <dd class="mt-0.5 font-semibold break-words tabular-nums"><Amount :value="item.amount" :currency="currency" /></dd>
        </div>
      </dl>

      <EmptyState v-if="rows.length === 0" :icon="ReceiptText" title="No transactions in this period" />
      <div v-else class="overflow-hidden rounded-xl border border-line bg-panel">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-line text-ash">
            <tr>
              <th scope="col" class="px-4 py-3 font-medium max-sm:hidden">Date</th>
              <th scope="col" class="px-4 py-3 font-medium">Transaction</th>
              <th scope="col" class="px-4 py-3 text-right font-medium max-sm:hidden">Dr</th>
              <th scope="col" class="px-4 py-3 text-right font-medium max-sm:hidden">Cr</th>
              <th scope="col" class="px-4 py-3 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr
              v-for="row in rows.slice(0, shownCount)"
              :key="row.transaction.id"
              class="cursor-pointer transition-colors hover:bg-surface"
              @click="forms.editTransaction(row.transaction)"
            >
              <td class="px-4 py-3 whitespace-nowrap text-ash tabular-nums max-sm:hidden">
                {{ formatNumericDate(row.transaction.date) }}
              </td>
              <td class="px-4 py-3">
                <button type="button" class="text-left font-medium break-words">{{ row.title }}</button>
                <p class="break-words text-ash">
                  <span class="sm:hidden">{{ formatDate(row.transaction.date, true) }}<template v-if="row.details"> · </template></span>
                  {{ row.details }}
                </p>
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap tabular-nums max-sm:hidden" :class="row.style"><Amount v-if="row.debit" :value="row.debit" :currency="currency" /></td>
              <td class="px-4 py-3 text-right whitespace-nowrap tabular-nums max-sm:hidden" :class="row.style"><Amount v-if="row.credit" :value="row.credit" :currency="currency" /></td>
              <td class="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                <span class="block font-medium sm:hidden" :class="row.style">
                  <Amount :value="row.debit || row.credit" :currency="currency" /> <span class="text-ash">{{ row.debit ? "Dr" : "Cr" }}</span>
                </span>
                <span class="max-sm:text-ash"><Amount :value="row.balance" :currency="currency" /></span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <AppButton v-if="rows.length > shownCount" variant="secondary" class="w-full" @click="shownCount += PAGE">
        Show more
      </AppButton>
      <p class="text-sm text-ash">
        {{
          isPerson
            ? "Dr is what they owe you more, and Cr is what they owe you less."
            : "Dr is money in and Cr is money out. A bank's own statement shows them the other way round."
        }}
      </p>
    </div>
  </div>
</template>
