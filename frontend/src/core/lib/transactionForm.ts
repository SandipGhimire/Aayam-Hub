import { inRupees } from "@/core/lib/money";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { Currency, MoneyAccount, MoneyTransaction } from "@/core/types/money/money.type";
import { parseAmount, parsePrice } from "@/core/utils/amount.util";

/** The types the form can add. A correction has its own form. */
export type FormType = "income" | "expense" | "contra" | "give" | "take";

/** What the user has typed and chosen. */
export interface TransactionForm {
  type: FormType;
  date: string;
  /** An income or expense that is not paid yet has a person instead of an account. */
  isUnpaid: boolean;
  personId: string;
  accountId: string;
  /** In dollars when rupees are exchanged for dollars, or the other way round. */
  amount: string;
  /** Total rupees before charges on a dollar-rupee exchange. Optional when `price` is given. */
  rupees?: string;
  toAccountId: string;
  price: string;
  charge: string;
  chargeFrom: "account" | "toAccount";
  categoryId: string;
  note: string;
}

export type TransactionInput = Omit<MoneyTransaction, "id" | "createdAt">;

interface Sides {
  account?: MoneyAccount;
  target?: MoneyAccount;
}

/** Between a rupee and a dollar account. */
export const isExchange = (type: FormType, { account, target }: Sides) =>
  type === "contra" && !!account && !!target && account.currency !== target.currency;

/** Dollars are always loaded from a bank. Between two dollar accounts nothing is bought. */
export const canLoadFrom = ({ type, currency }: MoneyAccount) => type === "bank" || currency === "USD";

/** The currency of the amount field. */
export const amountCurrency = (type: FormType, sides: Sides): Currency =>
  isExchange(type, sides) ? "USD" : (sides.account?.currency ?? "NPR");

export const isLoan = (type: FormType) => type === "give" || type === "take";

/**
 * Dollars that come in need the price of that day, and so does lending them, because people owe rupees. Dollars
 * that are spent don't: the app knows what they cost.
 */
export const needsPrice = (type: FormType, sides: Sides) =>
  isExchange(type, sides) || ((type === "income" || isLoan(type)) && sides.account?.currency === "USD");

type Result = { input: TransactionInput; errors?: undefined } | { input?: undefined; errors: FieldErrors };

/** Same limit as the server. */
const MAX_PRICE = 100_000;

/** Rate per dollar (in hundredths of a rupee) from total rupees and dollar cents. */
export const rateFromTotal = (rupees: number, cents: number) => Math.round((rupees * 10_000) / cents);

/** Checks the form as the server does, and turns it into a transaction. */
export function readTransaction(form: TransactionForm, sides: Sides, original?: MoneyTransaction | null): Result {
  const { type, date, categoryId } = form;
  const isUnpaid = form.isUnpaid && (type === "income" || type === "expense");
  const account = isUnpaid ? undefined : sides.account;
  const { target } = sides;
  const errors: FieldErrors = {};
  const isContra = type === "contra";
  const hasPerson = isUnpaid || isLoan(type);
  const hasCategory = type === "income" || type === "expense";
  const exchange = isExchange(type, { account, target });
  const currency = amountCurrency(type, { account, target });

  const amount = parseAmount(form.amount, currency);
  if (!amount) errors.amount = [amountMessage(currency)];

  const hasPrice = needsPrice(type, { account, target });
  const rupeesText = exchange ? (form.rupees?.trim() ?? "") : "";
  let totalRupees: number | null = null;
  let price: number | null = null;

  if (exchange && rupeesText) {
    totalRupees = parseAmount(rupeesText, "NPR");
    if (!totalRupees) {
      errors.rupees = [amountMessage("NPR")];
    } else if (amount) {
      const derived = rateFromTotal(totalRupees, amount);
      if (derived < 1 || derived > MAX_PRICE) errors.rupees = ["Check the dollar and rupee amounts."];
      else price = derived;
    }
  } else if (hasPrice) {
    price = parsePrice(form.price);
    if (!price) errors.price = ["Enter the rate per dollar, such as 135.50."];
  }

  if (!isUnpaid && !account) errors.accountId = ["Choose an account."];
  if (isContra && !target) errors.toAccountId = ["Choose the account it went to."];
  if (isContra && account && account === target) errors.toAccountId = ["Choose two different accounts."];
  if (hasPerson && !form.personId) errors.personId = ["Choose a person."];
  if (hasCategory && !categoryId) errors.categoryId = ["Choose a category."];

  let charge = 0;
  if (isContra && form.charge.trim()) {
    const chargeCurrency = (form.chargeFrom === "account" ? account : target)?.currency ?? "NPR";
    const typed = parseAmount(form.charge, chargeCurrency);
    if (typed === null) errors.charge = [amountMessage(chargeCurrency)];
    charge = typed ?? 0;
  }

  let from = amount ?? 0;
  let to = from;
  if (exchange && price) {
    const rupees = totalRupees ?? rupeesOf(from, price, sides, original);
    if (rupees === 0) errors.amount = ["This is less than one rupee."];
    if (account?.currency === "NPR") from = rupees;
    else to = rupees;
  }
  if (form.chargeFrom === "toAccount" && charge > 0 && charge >= to) {
    errors.charge = ["The charge is more than what arrives."];
  }

  if (Object.keys(errors).length > 0) return { errors };
  return {
    input: {
      type,
      date,
      accountId: isUnpaid ? null : form.accountId,
      amount: from,
      toAccountId: isContra ? form.toAccountId : null,
      toAmount: isContra ? to : null,
      charge,
      chargeFrom: charge > 0 ? form.chargeFrom : null,
      price,
      personId: hasPerson ? form.personId : null,
      categoryId: hasCategory ? categoryId : null,
      subscriptionId: type === "expense" ? (original?.subscriptionId ?? null) : null,
      note: form.note.trim(),
    },
  };
}

const amountMessage = (currency: Currency) =>
  currency === "NPR" ? "Enter whole rupees, such as 1200." : "Enter dollars, such as 15.99.";

/** What dollars are worth. A saved transaction keeps its rupees, which may be one off after the bank's rounding. */
function rupeesOf(cents: number, price: number, { account, target }: Sides, original?: MoneyTransaction | null): number {
  const isSame =
    original?.type === "contra" &&
    original.price === price &&
    original.accountId === account?.id &&
    original.toAccountId === target?.id;
  if (isSame && original.toAmount !== null) {
    if (account?.currency === "NPR" && original.toAmount === cents) return original.amount;
    if (account?.currency === "USD" && original.amount === cents) return original.toAmount;
  }
  return inRupees(cents, price);
}
