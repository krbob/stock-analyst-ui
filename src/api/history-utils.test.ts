import { describe, expect, it } from 'vitest';
import { buildHistorySnapshotKey, createHistoryRequest, matchesHistoryRequest } from './history-utils';
import type { StockHistory } from './types';

describe('createHistoryRequest', () => {
  it('normalizes symbol and currency while deduplicating indicators', () => {
    expect(createHistoryRequest(' aapl ', '1y', '1d', ['sma50', 'sma50', 'rsi'], ' eur ', true)).toEqual({
      symbol: 'AAPL',
      period: '1y',
      interval: '1d',
      indicatorsKey: 'rsi,sma50',
      currency: 'EUR',
      dividends: true,
    });
  });

  it('uses one stable indicator identity regardless of selection order and whitespace', () => {
    const first = createHistoryRequest('AAPL', '1y', undefined, [' sma50 ', 'rsi']);
    const second = createHistoryRequest('AAPL', '1y', undefined, ['rsi', 'sma50']);

    expect(first.indicatorsKey).toBe('rsi,sma50');
    expect(second.indicatorsKey).toBe(first.indicatorsKey);
  });
});

describe('matchesHistoryRequest', () => {
  const baseHistory: StockHistory = {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    period: '1y',
    interval: '1d',
    prices: [],
    adjustment: 'split-adjusted',
    provenance: {
      source: 'YAHOO_FINANCE',
      retrievedAt: '2026-07-12T10:00:00Z',
      unitScale: 1,
      adjustment: 'SPLIT_ADJUSTED',
      status: 'FRESH',
    },
    request: createHistoryRequest('AAPL', '1y', '1d', ['sma50'], 'EUR', true),
  };

  it('matches the exact request metadata', () => {
    expect(matchesHistoryRequest(baseHistory, createHistoryRequest('AAPL', '1y', '1d', ['sma50'], 'EUR', true))).toBe(true);
  });

  it('rejects stale data from a different symbol', () => {
    expect(matchesHistoryRequest(baseHistory, createHistoryRequest('MSFT', '1y', '1d', ['sma50'], 'EUR', true))).toBe(false);
  });

  it('rejects stale data from a different currency request', () => {
    expect(matchesHistoryRequest(baseHistory, createHistoryRequest('AAPL', '1y', '1d', ['sma50'], 'USD', true))).toBe(false);
  });

  it('rejects stale data from a different period request', () => {
    expect(matchesHistoryRequest(baseHistory, createHistoryRequest('AAPL', '5y', '1d', ['sma50'], 'EUR', true))).toBe(false);
  });
});

describe('buildHistorySnapshotKey', () => {
  it('returns empty for missing prices', () => {
    expect(buildHistorySnapshotKey([])).toBe('empty');
  });

  it('changes when the last candle content changes', () => {
    const first = buildHistorySnapshotKey([
      { date: '2025-01-01', open: 100, high: 110, low: 95, close: 105, volume: 1000, dividend: 0, timestamp: 1 },
    ]);
    const second = buildHistorySnapshotKey([
      { date: '2025-01-01', open: 100, high: 110, low: 95, close: 106, volume: 1000, dividend: 0, timestamp: 1 },
    ]);

    expect(second).not.toBe(first);
  });

  it('changes when a new candle is appended even if the last values repeat later', () => {
    const first = buildHistorySnapshotKey([
      { date: '2025-01-01', open: 100, high: 110, low: 95, close: 105, volume: 1000, dividend: 0, timestamp: 1 },
    ]);
    const second = buildHistorySnapshotKey([
      { date: '2025-01-01', open: 100, high: 110, low: 95, close: 105, volume: 1000, dividend: 0, timestamp: 1 },
      { date: '2025-01-02', open: 105, high: 112, low: 101, close: 105, volume: 1000, dividend: 0, timestamp: 2 },
    ]);

    expect(second).not.toBe(first);
  });
});

it('distinguishes overlapping date ranges and rolling periods', () => {
  const request = (from: string, to: string) => createHistoryRequest('A', { from, to }, '1d');
  const history = { request: request('2025-01-01', '2025-12-31') } as StockHistory;
  expect(matchesHistoryRequest(history, request('2025-01-01', '2025-12-31'))).toBe(true);
  expect(matchesHistoryRequest(history, request('2025-01-02', '2025-12-31'))).toBe(false);
  expect(matchesHistoryRequest(history, request('2025-01-01', '2025-12-30'))).toBe(false);
  expect(matchesHistoryRequest(history, createHistoryRequest('A', '1y', '1d'))).toBe(false);
});
