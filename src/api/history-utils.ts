import type { DateRange, HistoricalPrice, HistoryRequest, Interval, Period, StockHistory } from './types';

function normalizeSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

function normalizeCurrency(currency?: string): string | null {
  return currency?.trim().toUpperCase() ?? null;
}

export function buildIndicatorsKey(indicators?: string[]): string {
  if (!indicators || indicators.length === 0) return '';
  return [...new Set(indicators.map((indicator) => indicator.trim()).filter(Boolean))]
    .sort()
    .join(',');
}

export function createHistoryRequest(
  symbol: string,
  period: Period | DateRange,
  interval?: Interval,
  indicators?: string[],
  currency?: string,
  dividends?: boolean,
): HistoryRequest {
  return {
    symbol: normalizeSymbol(symbol),
    period,
    interval,
    indicatorsKey: buildIndicatorsKey(indicators),
    currency: normalizeCurrency(currency),
    dividends: Boolean(dividends),
  };
}

export function attachHistoryRequest(history: StockHistory, request: HistoryRequest): StockHistory {
  return {
    ...history,
    request,
  };
}

function samePeriod(a: Period | DateRange, b: Period | DateRange): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.from === b.from && a.to === b.to;
}

export function matchesHistoryRequest(
  history: StockHistory | undefined,
  request: HistoryRequest,
): history is StockHistory {
  return history?.request?.symbol === request.symbol
    && samePeriod(history.request.period, request.period)
    && history.request.interval === request.interval
    && history.request.indicatorsKey === request.indicatorsKey
    && history.request.currency === request.currency
    && history.request.dividends === request.dividends;
}

export function buildHistorySnapshotKey(prices: HistoricalPrice[]): string {
  const last = prices.at(-1);
  if (!last) return 'empty';

  return [
    prices.length,
    last.timestamp ?? last.date,
    last.open,
    last.high,
    last.low,
    last.close,
    last.volume,
    last.dividend,
  ].join(':');
}
