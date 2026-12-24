import type {
  MoneyChange,
  MoneyChanges,
  MoneyData,
  MoneyRow,
  MoneyTransaction,
} from "@/core/types/money/money.type";

export const EMPTY_MONEY: MoneyData = { accounts: [], people: [], categories: [], subscriptions: [], transactions: [] };

interface Row {
  id: string;
  createdAt: number;
}

/** Replaces the rows that changed, adds new ones and removes deleted ones. Oldest first, as the server sends them. */
function mergeRows<T extends Row>(rows: T[], changed: T[], deleted: ReadonlySet<string>): T[] {
  if (changed.length === 0 && !rows.some(({ id }) => deleted.has(id))) return rows;
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const row of changed) byId.set(row.id, row);
  for (const id of deleted) byId.delete(id);
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

/** The lists with changes from the server applied. */
export function mergeMoney(data: MoneyData, changes: Partial<Omit<MoneyChanges, "revision">>): MoneyData {
  const deleted = new Set(changes.deleted);
  return {
    accounts: mergeRows(data.accounts, changes.accounts ?? [], deleted),
    people: mergeRows(data.people, changes.people ?? [], deleted),
    categories: mergeRows(data.categories, changes.categories ?? [], deleted),
    subscriptions: mergeRows(data.subscriptions, changes.subscriptions ?? [], deleted),
    transactions: mergeRows(data.transactions, changes.transactions ?? [], deleted),
  };
}

/** The id of the row a change is about. */
export const targetOf = (change: MoneyChange) => (change.type === "add" ? change.row.id : change.id);

const REFERENCES = ["accountId", "toAccountId", "personId", "categoryId", "subscriptionId"] as const;

/** Whether a change is about one of these rows, or refers to one, such as a transaction of an account. */
export function dependsOn(change: MoneyChange, ids: ReadonlySet<string>): boolean {
  if (ids.has(targetOf(change))) return true;
  if (change.type === "remove") return false;
  const fields = (change.type === "add" ? change.row : change.changes) as Partial<MoneyTransaction>;
  return REFERENCES.some((key) => ids.has(fields[key] ?? ""));
}

/** The lists with a change of the user made. One that no longer fits does nothing. */
export function applyMoneyChange(data: MoneyData, change: MoneyChange): MoneyData {
  const { kind } = change;
  const rows: MoneyRow[] = data[kind];
  if (change.type === "remove") return mergeMoney(data, { deleted: [change.id] });
  const current = rows.find(({ id }) => id === targetOf(change));
  if (change.type === "add") return current ? data : mergeMoney(data, { [kind]: [change.row] });
  return current ? mergeMoney(data, { [kind]: [{ ...current, ...change.changes }] }) : data;
}
