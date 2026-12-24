/** A round number at or above `value`, so that an axis ends on something easy to read. */
export function niceMax(value: number): number {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 8, 10].find((step) => step * size >= value) ?? 10;
  return step * size;
}

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** "40K" or "1.2L", for the axis of a chart. */
export const formatCompact = (value: number) => compact.format(value).replace("T", "K");

/** Round values from the top of a line chart to its bottom, with all of `values` between them. */
export function lineTicks(values: number[]): number[] {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = niceMax((high - low) / 3) || niceMax(Math.abs(high) / 2) || 1;
  const bottom = Math.floor(low / step) * step;
  const top = Math.max(Math.ceil(high / step) * step, bottom + step);
  return Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, index) => top - index * step);
}
