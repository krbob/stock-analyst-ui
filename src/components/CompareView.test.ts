import { describe, it, expect } from 'vitest';
import type { Time } from 'lightweight-charts';
import { formatGain, formatMarketCap, formatNumber, formatRatioPercent } from '../lib/format';
import { normalizeFromTime, findBaseIndexByTime, findBestIdx, commonComparison, visibleWindow, zoomWindow } from './compare-utils';
import type { HistoricalPrice } from '../api/types';

function mkPrice(date: string, close: number): HistoricalPrice {
  return { date, close, open: close, high: close, low: close, volume: 0 } as HistoricalPrice;
}

// ---------------------------------------------------------------------------
// normalizeFromTime
// ---------------------------------------------------------------------------

describe('normalizeFromTime', () => {
  it('returns empty for empty array', () => {
    expect(normalizeFromTime([], null)).toEqual([]);
  });

  it('returns empty when base close is 0', () => {
    expect(normalizeFromTime([mkPrice('2025-01-01', 0)], null)).toEqual([]);
  });

  it('first point is always 0% when baseTime is null', () => {
    const result = normalizeFromTime([
      mkPrice('2025-01-01', 100),
      mkPrice('2025-01-02', 110),
    ], null);
    expect(result[0].value).toBe(0);
  });

  it('calculates percentage change correctly', () => {
    const result = normalizeFromTime([
      mkPrice('2025-01-01', 100),
      mkPrice('2025-01-02', 110),
      mkPrice('2025-01-03', 90),
    ], null);
    expect(result[1].value).toBeCloseTo(10);
    expect(result[2].value).toBeCloseTo(-10);
  });

  it('normalizes from a specific base time', () => {
    const result = normalizeFromTime([
      mkPrice('2025-01-01', 100),
      mkPrice('2025-01-02', 110),
      mkPrice('2025-01-03', 121),
    ], '2025-01-02' as Time);
    expect(result[0].value).toBeCloseTo(-9.09, 1); // (100/110 - 1) * 100
    expect(result[1].value).toBe(0);                // (110/110 - 1) * 100
    expect(result[2].value).toBeCloseTo(10);         // (121/110 - 1) * 100
  });

  it('handles baseTime before all data — normalizes from first point', () => {
    const result = normalizeFromTime([
      mkPrice('2025-02-01', 100),
      mkPrice('2025-02-02', 120),
    ], '2025-01-01' as Time);
    expect(result[0].value).toBe(0);
    expect(result[1].value).toBeCloseTo(20);
  });

  it('handles baseTime after all data — normalizes from last point', () => {
    const result = normalizeFromTime([
      mkPrice('2025-01-01', 100),
      mkPrice('2025-01-02', 200),
    ], '2025-12-31' as Time);
    expect(result[0].value).toBeCloseTo(-50); // (100/200 - 1) * 100
    expect(result[1].value).toBe(0);
  });

  it('two instruments with different start dates normalize correctly from same baseTime', () => {
    const longHistory = [
      mkPrice('2020-01-01', 50),
      mkPrice('2021-01-01', 80),
      mkPrice('2022-01-01', 100),
      mkPrice('2023-01-01', 120),
    ];
    const shortHistory = [
      mkPrice('2022-01-01', 200),
      mkPrice('2023-01-01', 250),
    ];

    const baseTime = '2022-01-01' as Time;
    const resultLong = normalizeFromTime(longHistory, baseTime);
    const resultShort = normalizeFromTime(shortHistory, baseTime);

    // Both should normalize from their 2022-01-01 data point
    expect(resultLong[2].value).toBe(0);   // 2022-01-01: base for long
    expect(resultShort[0].value).toBe(0);  // 2022-01-01: base for short

    // Both should show correct % for 2023-01-01
    expect(resultLong[3].value).toBeCloseTo(20);  // (120/100 - 1) * 100
    expect(resultShort[1].value).toBeCloseTo(25);  // (250/200 - 1) * 100
  });
});

// ---------------------------------------------------------------------------
// findBaseIndexByTime
// ---------------------------------------------------------------------------

describe('findBaseIndexByTime', () => {
  const prices = [
    mkPrice('2025-01-01', 100),
    mkPrice('2025-01-03', 110),
    mkPrice('2025-01-05', 120),
    mkPrice('2025-01-07', 130),
  ];

  it('finds exact date match', () => {
    expect(findBaseIndexByTime(prices, '2025-01-03' as Time)).toBe(1);
  });

  it('finds first date after target when no exact match', () => {
    expect(findBaseIndexByTime(prices, '2025-01-02' as Time)).toBe(1);
  });

  it('returns 0 when target is before all data', () => {
    expect(findBaseIndexByTime(prices, '2024-01-01' as Time)).toBe(0);
  });

  it('returns last index when target is after all data', () => {
    expect(findBaseIndexByTime(prices, '2026-01-01' as Time)).toBe(prices.length - 1);
  });

  it('works with single-element array', () => {
    const single = [mkPrice('2025-06-01', 50)];
    expect(findBaseIndexByTime(single, '2025-01-01' as Time)).toBe(0);
    expect(findBaseIndexByTime(single, '2025-06-01' as Time)).toBe(0);
    expect(findBaseIndexByTime(single, '2025-12-01' as Time)).toBe(0);
  });

  it('finds first element', () => {
    expect(findBaseIndexByTime(prices, '2025-01-01' as Time)).toBe(0);
  });

  it('finds last element', () => {
    expect(findBaseIndexByTime(prices, '2025-01-07' as Time)).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// findBestIdx
// ---------------------------------------------------------------------------

describe('findBestIdx', () => {
  it('finds max index', () => {
    expect(findBestIdx([10, 30, 20], 'max')).toBe(1);
  });

  it('finds min index', () => {
    expect(findBestIdx([10, 30, 20], 'min')).toBe(0);
  });

  it('returns -1 for all nulls', () => {
    expect(findBestIdx([null, null], 'max')).toBe(-1);
  });

  it('skips null values', () => {
    expect(findBestIdx([null, 5, null, 10], 'max')).toBe(3);
  });

  it('skips string values', () => {
    expect(findBestIdx(['Tech', 'Finance'], 'max')).toBe(-1);
  });

  it('handles negative values for max', () => {
    expect(findBestIdx([-5, -3, -10], 'max')).toBe(1);
  });

  it('handles negative values for min', () => {
    expect(findBestIdx([-5, -3, -10], 'min')).toBe(2);
  });

  it('handles single value', () => {
    expect(findBestIdx([42], 'max')).toBe(0);
  });

  it('returns -1 when best value is tied', () => {
    expect(findBestIdx([10, 30, 30], 'max')).toBe(-1);
    expect(findBestIdx([5, 5, 10], 'min')).toBe(-1);
  });

  it('highlights best when no tie', () => {
    expect(findBestIdx([0, 0.01, 0], 'max')).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Formatting functions
// ---------------------------------------------------------------------------

describe('formatting functions', () => {
  describe('formatNumber', () => {
    it('formats to 2 decimal places', () => {
      expect(formatNumber(123.456)).toBe('123.46');
      expect(formatNumber(0)).toBe('0.00');
    });
  });

  describe('formatGain', () => {
    it('adds + for positive', () => {
      expect(formatGain(0.2)).toBe('+20.00%');
    });

    it('shows - for negative', () => {
      expect(formatGain(-0.05)).toBe('-5.00%');
    });

    it('handles zero', () => {
      expect(formatGain(0)).toBe('+0.00%');
    });
  });

  describe('formatRatioPercent', () => {
    it('formats rate as percentage without +', () => {
      expect(formatRatioPercent(0.15)).toBe('15.00%');
      expect(formatRatioPercent(0.004)).toBe('0.40%');
    });
  });

  describe('formatMarketCap', () => {
    it('formats trillions', () => {
      expect(formatMarketCap(3.8e12)).toBe('3.8T');
    });

    it('formats billions', () => {
      expect(formatMarketCap(1.5e9)).toBe('1.5B');
    });

    it('formats millions', () => {
      expect(formatMarketCap(42e6)).toBe('42.0M');
    });

    it('formats small numbers', () => {
      expect(formatMarketCap(1234)).toBe('1234');
    });
  });
});

describe('commonComparison', () => {
  it('uses the same first and last close even with missing sessions on different exchanges', () => {
    const result = commonComparison([
      [mkPrice('2026-08-17', 50), mkPrice('2026-08-19', 100), mkPrice('2026-08-21', 110), mkPrice('2026-08-24', 150)],
      [mkPrice('2026-08-18', 200), mkPrice('2026-08-19', 200), mkPrice('2026-08-20', 190), mkPrice('2026-08-21', 190)],
    ])!;
    expect(result.observations.map(p => p.date)).toEqual(['2026-08-19', '2026-08-21']);
    expect(result.series.map(line => line[0].value)).toEqual([0, 0]);
    expect(result.returns[0]).toBeCloseTo(10);
    expect(result.returns[1]).toBeCloseTo(-5);
    expect(result.gap).toBeCloseTo(15);
  });

  it('requires two shared observations and a usable baseline for every symbol', () => {
    const prices = [mkPrice('2026-01-01', 1), mkPrice('2026-01-02', 3)];
    expect(commonComparison([prices, []])).toBeNull();
    expect(commonComparison([prices, [prices[1]]])).toBeNull();
    expect(commonComparison([prices, [mkPrice('2026-01-02', 0), mkPrice('2026-01-03', 6)]])).toBeNull();
    expect(commonComparison([prices, [mkPrice('2026-01-01', 0), prices[1]]])).toBeNull();
    expect(commonComparison([prices, [mkPrice('2026-01-01', NaN), prices[1]]])).toBeNull();
  });

  it('matches intraday bars by timestamp and computes the spread across three symbols', () => {
    const prices = (end: number) => [100, end].map((c, i) => ({ ...mkPrice('2026-08-20', c), timestamp: 500 + i * 300 }));
    const result = commonComparison([prices(105), prices(110), prices(95)])!;
    expect(result.intraday).toBe(true);
    expect(result.gap).toBeCloseTo(15);
  });

  it('snaps zoom to fully visible observations and clamps both edges', () => {
    expect(visibleWindow({ from: -1.5, to: 8.9 }, 8)).toEqual({ from: 0, to: 7 });
    expect(visibleWindow({ from: 1.1, to: 6.9 }, 8)).toEqual({ from: 2, to: 6 });
    expect(zoomWindow({ from: 0, to: 9 }, 10, 0.6)).toEqual({ from: 2, to: 7 });
    expect(zoomWindow({ from: 5, to: 9 }, 10, 1.6)).toEqual({ from: 2, to: 9 });
  });
});

it('rebases intraday data strictly inside the confirmed time window', () => {
  const prices = [100, 110, 121, 105].map((c, i) => ({ ...mkPrice('2026-08-20', c), timestamp: 500 + i * 300 }));
  const result = commonComparison([prices, prices], { start: 800, end: 1100 })!;
  expect(result.observations.map(p => p.timestamp)).toEqual([800, 1100]);
  expect(result.returns[0]).toBeCloseTo(10);
});
