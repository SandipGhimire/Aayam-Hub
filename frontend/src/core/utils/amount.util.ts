import type { Currency } from "@/core/types/money/money.type";

/** Same limit as the server. */
const MAX_AMOUNT = 10_000_000_000;

const rupeeFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const dollarFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "Rs 1,29,618" or "$ 134.01". Below zero, as in accounting: "(Rs 150)". */
export function formatAmount(amount: number, currency: Currency): string {
  const size = Math.abs(amount);
  const text = currency === "NPR" ? `Rs ${rupeeFormat.format(size)}` : `$ ${dollarFormat.format(size / 100)}`;
  return amount < 0 ? `(${text})` : text;
}

/** "135.00" */
export const formatPrice = (price: number) => (price / 100).toFixed(2);

/** Reads digits as text, because `15.99 * 100` is not exactly 1599. `null` when it is not an amount. */
function parseDecimal(text: string, decimals: number): number | null {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text.replace(/[\s,]/g, ""));
  const whole = match?.[1] ?? "";
  const fraction = match?.[2] ?? "";
  if (!match || (!whole && !fraction) || fraction.length > decimals) return null;
  const value = Number(`${whole || "0"}${fraction.padEnd(decimals, "0")}`);
  return value <= MAX_AMOUNT ? value : null;
}

/** "1,200" gives 1200 rupees, and "15.99" gives 1599 cents. */
export const parseAmount = (text: string, currency: Currency) => parseDecimal(text, currency === "NPR" ? 0 : 2);

/** "135.5" gives 13550. */
export const parsePrice = (text: string) => parseDecimal(text, 2);

/** For an input field: "15.99", without a sign for the currency or separators. */
export function amountToText(amount: number, currency: Currency): string {
  return currency === "NPR" ? String(amount) : (amount / 100).toFixed(2);
}
