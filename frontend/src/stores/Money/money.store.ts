import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { isSessionRemembered } from "@/core/app/jwt";
import { buildLedger, compareTransactions, totalsOf } from "@/core/lib/money";
import { applyMoneyChange, dependsOn, EMPTY_MONEY, mergeMoney, targetOf } from "@/core/lib/moneyData";
import { loadMoneyVault, saveMoneyVault } from "@/core/lib/moneyVault";
import { isNative } from "@/core/native/platform";
import type {
  Currency,
  MoneyChange,
  MoneyChanges,
  MoneyData,
  MoneyKind,
  MoneyRow,
  MoneySubscription,
  PendingMoneyChange,
} from "@/core/types/money/money.type";
import { formatAmount } from "@/core/utils/amount.util";
import { newId } from "@/core/utils/id.util";
import { useToastStore } from "@/stores/App/toast.store";

type Row<K extends MoneyKind> = MoneyData[K][number];
/** What the user fills in. The id and date of creation are added to it. */
export type RowInput<K extends MoneyKind> = Omit<Row<K>, "id" | "createdAt">;

const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]));

/**
 * Accounts, people, categories and transactions, every change to them, and everything that follows from them. A
 * change shows at once, is saved on the phone, and waits in `pending` until `moneySync.store.ts` has sent it.
 */
export const useMoneyStore = defineStore("money", () => {
  const toast = useToastStore();

  const userId = ref<string | null>(null);
  /** Hidden every time the app opens, for when someone is looking. */
  const areAmountsHidden = ref(true);
  /** As the server has it. */
  const saved = shallowRef<MoneyData>(EMPTY_MONEY);
  const pending = shallowRef<PendingMoneyChange[]>([]);
  /** The newest change of the server this device has. */
  const serverRevision = ref(0);
  /** Whether the lists are known, from the phone or the server. Until then they are only empty. */
  const isReady = ref(false);
  /** Goes up with every change the user makes. */
  const revision = ref(0);

  /** The server's lists with the waiting changes on top. */
  const data = computed(() => pending.value.reduce((lists, { change }) => applyMoneyChange(lists, change), saved.value));
  /** Changes the server refused. */
  const problems = computed(() => pending.value.filter(({ error }) => error !== undefined));

  // ---- What follows from the lists

  const accounts = computed(() => byId(data.value.accounts));
  const people = computed(() => byId(data.value.people));
  const categories = computed(() => byId(data.value.categories));
  const subscriptions = computed(() => byId(data.value.subscriptions));
  const ledger = computed(() => buildLedger(data.value));
  /** What each transaction did, by its id. */
  const entries = computed(() => new Map(ledger.value.entries.map((entry) => [entry.transaction.id, entry])));
  const totals = computed(() => totalsOf(ledger.value));
  const hasDollars = computed(() => ledger.value.dollarIds.size > 0);
  const newestFirst = computed(() => [...data.value.transactions].sort((a, b) => compareTransactions(b, a)));
  /** Accounts that can be chosen for something new. */
  const openAccounts = computed(() => data.value.accounts.filter(({ archived }) => !archived));
  /** Transactions that spent more dollars than the app knew of. */
  const shortIds = computed(
    () => new Set(ledger.value.entries.filter(({ isShort }) => isShort).map(({ transaction }) => transaction.id)),
  );

  const usedIds = computed(
    () =>
      new Set([
        ...data.value.transactions.flatMap(({ accountId, toAccountId, personId, categoryId, subscriptionId }) => [
          accountId,
          toAccountId,
          personId,
          categoryId,
          subscriptionId,
        ]),
        ...data.value.subscriptions.flatMap(({ accountId, categoryId }) => [accountId, categoryId]),
      ]),
  );
  /** Something that is in use can be archived, but not deleted. */
  const isUsed = (id: string) => usedIds.value.has(id);

  /** An amount for the label of a chart, which can't be blurred. Pages show amounts with `Amount.vue`. */
  function show(amount: number, currency: Currency = "NPR"): string {
    return areAmountsHidden.value ? "hidden" : formatAmount(amount, currency);
  }

  // ---- Loading and saving

  /** Loads what the phone has saved for this user. Does nothing when their lists are open already. */
  async function open(id: string): Promise<void> {
    if (userId.value === id) return;
    clear();
    userId.value = id;
    const vault = keepsVault() ? await loadMoneyVault(id) : null;
    // Signed out while loading.
    if (userId.value !== id || !vault || isReady.value) return;
    saved.value = vault.data;
    pending.value = vault.pending;
    serverRevision.value = vault.revision;
    isReady.value = vault.revision > 0;
  }

  /** Removes everything from memory. What the phone has saved stays. */
  function clear(): void {
    userId.value = null;
    saved.value = EMPTY_MONEY;
    pending.value = [];
    serverRevision.value = 0;
    isReady.value = false;
    areAmountsHidden.value = true;
  }

  /** As for the Authenticator, only a phone that opens without a password keeps a copy. */
  const keepsVault = () => isNative && isSessionRemembered();

  async function save(): Promise<void> {
    if (!userId.value || !isReady.value || !keepsVault()) return;
    try {
      await saveMoneyVault({
        userId: userId.value,
        revision: serverRevision.value,
        data: saved.value,
        pending: pending.value,
      });
    } catch (error) {
      console.error(`[${APP_CONFIG.name}] Could not save Money`, error);
      toast.show("Could not save on this phone. Stay online until it has synced.");
    }
  }

  // ---- Changes the user makes

  /** Several changes that belong together are saved at once. */
  async function commit(...changes: MoneyChange[]): Promise<void> {
    if (!isReady.value) throw new Error("Money is still loading.");
    pending.value = [...pending.value, ...changes.map((change) => ({ id: newId(), change }))];
    await save();
    revision.value++;
  }

  const newRow = <K extends MoneyKind>(kind: K, input: RowInput<K>) => {
    const row = { ...input, id: newId(), createdAt: Date.now() } as unknown as MoneyRow;
    return { type: "add", kind, row } as const;
  };

  async function add<K extends MoneyKind>(kind: K, input: RowInput<K>): Promise<string> {
    const change = newRow(kind, input);
    await commit(change);
    return change.row.id;
  }

  const update = <K extends MoneyKind>(kind: K, id: string, changes: Partial<RowInput<K>>) =>
    commit({ type: "update", kind, id, changes: changes as Partial<MoneyRow> });

  const remove = (kind: MoneyKind, id: string) => commit({ type: "remove", kind, id });

  /** Moves a subscription to its next renewal, and adds what was paid as an expense. */
  function renew(
    { id, name, categoryId }: MoneySubscription,
    payment: Pick<Row<"transactions">, "amount" | "accountId" | "date"> | null,
    changes: Partial<RowInput<"subscriptions">>,
  ): Promise<void> {
    const update: MoneyChange = { type: "update", kind: "subscriptions", id, changes };
    if (!payment) return commit(update);
    const expense = newRow("transactions", {
      ...payment,
      type: "expense",
      toAccountId: null,
      toAmount: null,
      charge: 0,
      chargeFrom: null,
      price: null,
      personId: null,
      categoryId,
      subscriptionId: id,
      note: name,
    });
    return commit(expense, update);
  }

  // ---- Used by the sync

  /** The oldest change to send. Skips refused ones, and later changes that depend on them. */
  function nextPending(): PendingMoneyChange | undefined {
    const blocked = new Set(problems.value.map(({ change }) => targetOf(change)));
    return pending.value.find(({ error, change }) => error === undefined && !dependsOn(change, blocked));
  }

  /** The server has this change, or it no longer matters. `changes` is what the server made of it. */
  async function settle(id: string, changes: Partial<Omit<MoneyChanges, "revision">> = {}): Promise<void> {
    saved.value = mergeMoney(saved.value, changes);
    pending.value = pending.value.filter((item) => item.id !== id);
    await save();
  }

  /** Marks a waiting change as refused, or takes that mark away. */
  async function mark(id: string, error?: string): Promise<void> {
    pending.value = pending.value.map((item) =>
      item.id === id ? { id, change: item.change, ...(error !== undefined && { error }) } : item,
    );
    await save();
  }

  /** Takes over what the server has changed. */
  async function receive({ revision: newest, ...changes }: MoneyChanges): Promise<void> {
    const isNew = !isReady.value || newest !== serverRevision.value;
    // From the start, so nothing older may stay behind.
    saved.value = mergeMoney(serverRevision.value === 0 ? EMPTY_MONEY : saved.value, changes);
    serverRevision.value = newest;
    isReady.value = true;
    if (isNew) await save();
  }

  return {
    userId,
    areAmountsHidden,
    pending,
    problems,
    serverRevision,
    isReady,
    revision,
    data,
    accounts,
    people,
    categories,
    subscriptions,
    ledger,
    entries,
    totals,
    hasDollars,
    newestFirst,
    openAccounts,
    shortIds,
    isUsed,
    show,
    open,
    clear,
    save,
    add,
    update,
    remove,
    renew,
    nextPending,
    settle,
    mark,
    receive,
  };
});
