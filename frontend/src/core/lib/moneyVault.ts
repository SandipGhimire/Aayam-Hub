import { createEncryptedStore } from "@/core/lib/encryptedStore";
import { EMPTY_MONEY } from "@/core/lib/moneyData";
import { kvStore } from "@/core/native/storage";
import type { MoneyData, MoneyTransaction, PendingMoneyChange } from "@/core/types/money/money.type";

/** Everything kept on the phone to use Money without the server. */
export interface MoneyVault {
  userId: string;
  /** The newest change of the server that is in `data`. */
  revision: number;
  /** As the server has it, without the waiting changes. */
  data: MoneyData;
  /** Oldest first. */
  pending: PendingMoneyChange[];
}

interface MainBlock extends Omit<MoneyVault, "data"> {
  version: 1;
  lists: Omit<MoneyData, "transactions">;
  /** The years that have a block of transactions. */
  years: string[];
}

/*
 * Transactions keep growing, so they are in one block per year, and only years that changed are written again.
 * Everything else is in the main block. It is written last: if the app is closed halfway, it still has the old
 * revision and the waiting changes, and the next sync brings the rest again.
 */

const MAIN = "money.main";
const yearBlock = (year: string) => `money.year.${year}`;
/** Not secret. Tells which blocks to delete, also when they can't be read any more. */
const YEARS = "money.years";

const store = createEncryptedStore("money.vaultKey");

/** What each year's block contains now. */
let written = new Map<string, string>();

export function saveMoneyVault({ data, ...rest }: MoneyVault): Promise<void> {
  const { transactions, ...lists } = data;
  const byYear = new Map<string, MoneyTransaction[]>();
  for (const transaction of transactions) {
    const year = transaction.date.slice(0, 4);
    byYear.set(year, [...(byYear.get(year) ?? []), transaction]);
  }
  // Encoded now, because the lists can change before it is this save's turn.
  const years = [...byYear].map(([year, rows]) => [year, JSON.stringify(rows)] as const);
  const block: MainBlock = { version: 1, ...rest, lists, years: [...byYear.keys()] };
  const main = JSON.stringify(block);

  return store.inOrder(async () => {
    const known = (await kvStore.get<string[]>(YEARS)) ?? [];
    await kvStore.set(YEARS, [...new Set([...known, ...byYear.keys()])]);
    for (const [year, json] of years) {
      if (written.get(year) === json) continue;
      await store.write(yearBlock(year), json);
      written.set(year, json);
    }
    await store.write(MAIN, main);
  });
}

/**
 * The user's saved vault, or `null`. When something is missing, only the waiting changes come back, with
 * revision 0, so that the next sync downloads everything.
 */
export function loadMoneyVault(userId: string): Promise<MoneyVault | null> {
  return store.inOrder(async () => {
    const main = await store.read<MainBlock>(MAIN);
    if (main?.version !== 1 || main.userId !== userId) return null;
    const transactions: MoneyTransaction[] = [];
    // Saved by a version of the app that did not know all of today's lists.
    let isComplete = Object.keys(EMPTY_MONEY).every((kind) => kind === "transactions" || kind in main.lists);
    for (const year of main.years) {
      const rows = await store.read<MoneyTransaction[]>(yearBlock(year));
      if (rows) {
        written.set(year, JSON.stringify(rows));
        transactions.push(...rows);
      } else isComplete = false;
    }
    const { revision, pending, lists } = main;
    return { userId, pending, revision: isComplete ? revision : 0, data: { ...EMPTY_MONEY, ...lists, transactions } };
  });
}

export function deleteMoneyVault(): Promise<void> {
  return store.inOrder(async () => {
    written = new Map();
    const years = (await kvStore.get<string[]>(YEARS)) ?? [];
    await store.destroy([MAIN, YEARS, ...years.map(yearBlock)]);
  });
}
