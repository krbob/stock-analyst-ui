import type { Time } from 'lightweight-charts';
import type { HistoricalPrice } from '../api/types';
import type { ComparisonRange } from '../lib/date-range';

export function chartTime(p: HistoricalPrice): Time {
  return p.timestamp != null ? p.timestamp as Time : p.date as Time;
}

/**
 * Binary search: find the first price entry with time >= baseTime.
 * Falls back to the last index if all entries are before baseTime.
 */
export function findBaseIndexByTime(prices: HistoricalPrice[], baseTime: Time): number {
  let lo = 0;
  let hi = prices.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (chartTime(prices[mid]) < baseTime) lo = mid + 1;
    else hi = mid;
  }
  return Math.min(lo, prices.length - 1);
}

/**
 * Normalize prices as percentage change from a base point.
 * When baseTime is null, normalizes from the first data point (index 0).
 * Otherwise finds the closest data point at or after baseTime.
 */
export function normalizeFromTime(
  prices: HistoricalPrice[],
  baseTime: Time | null,
): { time: Time; value: number }[] {
  if (prices.length === 0) return [];
  const idx = baseTime === null ? 0 : findBaseIndexByTime(prices, baseTime);
  const base = prices[idx].close;
  if (base === 0) return [];
  return prices.map((p) => ({
    time: chartTime(p),
    value: (p.close / base - 1) * 100,
  }));
}

export function findBestIdx(values: (number | string | null | undefined)[], dir: 'max' | 'min'): number {
  let best = -1;
  let bestVal = dir === 'max' ? -Infinity : Infinity;
  let tied = false;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (typeof v !== 'number') continue;
    if (dir === 'max' ? v > bestVal : v < bestVal) {
      bestVal = v;
      best = i;
      tied = false;
    } else if (v === bestVal) {
      tied = true;
    }
  }
  return tied ? -1 : best;
}

// Compare like-for-like observations only. A shared calendar also makes a
// logical chart index refer to the same session for every symbol.
export function commonComparison(histories: HistoricalPrice[][], selection?: ComparisonRange['times']) {
  if (!histories.length || histories.some((prices) => !prices.length)) return null;

  const lookups = histories.map((prices) => new Map(prices
    .filter(({ close, timestamp }) => Number.isFinite(close) && (!selection ||
      (timestamp != null && timestamp >= selection.start && timestamp <= selection.end)))
    .map((price) => [chartTime(price), price])));
  const times = [...lookups[0].keys()].filter((time) => lookups.every((lookup) => lookup.has(time)));
  const start = times.findIndex((time) => lookups.every((lookup) => lookup.get(time)!.close !== 0));
  if (start < 0 || start === times.length - 1) return null;

  const shared = times.slice(start);
  const series = lookups.map((lookup) => normalizeFromTime(shared.map((time) => lookup.get(time)!), null));
  const returns = series.map((line) => line.at(-1)!.value);
  return {
    series,
    returns,
    gap: Math.max(...returns) - Math.min(...returns),
    observations: shared.map((time) => lookups[0].get(time)!),
    intraday: typeof shared[0] === 'number',
  };
}

export interface ChartWindow {
  from: number;
  to: number;
}

export function visibleWindow(range: ChartWindow, count: number): ChartWindow {
  return {
    from: Math.max(0, Math.ceil(range.from - 0.0001)),
    to: Math.min(count - 1, Math.floor(range.to + 0.0001)),
  };
}

export function zoomWindow({ from, to }: ChartWindow, count: number, factor: number): ChartWindow {
  const size = Math.min(count, Math.max(2, Math.round((to - from + 1) * factor)));
  const start = Math.min(count - size, Math.max(0, Math.round((from + to + 1 - size) / 2)));
  return { from: start, to: start + size - 1 };
}
