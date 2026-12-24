import type { Names } from "@/core/lib/history";
import type { MoneyTransaction } from "@/core/types/money/money.type";
import { formatPrice } from "@/core/utils/amount.util";

/** Whether money came in or went out. `null` for a contra, which only moves it. */
export function directionOf({ type, amount }: Pick<MoneyTransaction, "type" | "amount">): "in" | "out" | null {
  if (type === "contra") return null;
  if (type === "correction") return amount > 0 ? "in" : "out";
  return type === "income" || type === "take" ? "in" : "out";
}

/** The names of a transaction for a list. In a statement, `seenFrom` is the account or person it is of. */
export function describeTransaction(
  { type, accountId, toAccountId, personId, categoryId, price }: MoneyTransaction,
  { accounts, people, categories }: Names,
  seenFrom?: string,
): { title: string; place: string } {
  const account = accounts.get(accountId ?? "")?.name ?? "";
  const target = accounts.get(toAccountId ?? "")?.name ?? "";
  const person = people.get(personId ?? "")?.name ?? "";
  const category = categories.get(categoryId ?? "")?.name;

  switch (type) {
    case "income":
    case "expense": {
      const name = category ?? (type === "income" ? "Income" : "Expense");
      return { title: name, place: account || `${person}, not paid yet` };
    }
    case "contra": {
      const title =
        seenFrom === accountId ? `To ${target}` : seenFrom === toAccountId ? `From ${account}` : `${account} to ${target}`;
      return { title, place: price === null ? "Contra" : `Rs ${formatPrice(price)} per dollar` };
    }
    case "give":
      return { title: seenFrom === personId ? `Gave from ${account}` : `Gave ${person}`, place: account };
    case "take":
      return { title: seenFrom === personId ? `Took to ${account}` : `Took from ${person}`, place: account };
    case "correction":
      return { title: person && seenFrom !== personId ? `Correction for ${person}` : "Correction", place: account };
  }
}
