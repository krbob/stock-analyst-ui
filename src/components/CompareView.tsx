import { useMemo } from 'react';
import { useStockHistory, useCompare } from '../api/queries';
import type { CompareResult, Interval, Period, Quote } from '../api/types';
import type { ComparisonRange } from '../lib/date-range';
import { createHistoryRequest, matchesHistoryRequest } from '../api/history-utils';
import { useChartTheme } from '../hooks/useChartTheme';
import { formatGain, formatMarketCap, formatNumber, formatRatioPercent } from '../lib/format';
import { formatRecommendation } from '../lib/recommendation';
import { commonComparison, findBestIdx } from './compare-utils';
import ComparisonChart from './ComparisonChart';
import DataProvenanceBar from './DataProvenanceBar';
import { historyProvenance, quoteProvenance } from '../lib/data-provenance';

// ---------------------------------------------------------------------------
// Table helpers
// ---------------------------------------------------------------------------

type MetricFn = (q: Quote) => number | string | null | undefined;

interface Metric {
  label: string;
  get: MetricFn;
  fmt: (v: number | string | null | undefined) => string;
  highlightHighestReturn?: boolean;
  gain?: boolean;
}

const METRICS: Metric[] = [
  { label: 'As of', get: (q) => q.date, fmt: (v) => v != null ? String(v) : '—' },
  { label: 'Price', get: (q) => q.lastPrice, fmt: (v) => formatNumber(v as number | null) },
  { label: 'Market Cap', get: (q) => q.marketCap, fmt: (v) => formatMarketCap(v as number | null) },
  { label: 'Forward P/E', get: (q) => q.peRatio, fmt: (v) => formatNumber(v as number | null) },
  { label: 'P/B', get: (q) => q.pbRatio, fmt: (v) => formatNumber(v as number | null) },
  { label: 'EPS', get: (q) => q.eps, fmt: (v) => formatNumber(v as number | null) },
  { label: 'ROE', get: (q) => q.roe, fmt: (v) => formatRatioPercent(v as number | null) },
  { label: 'Beta', get: (q) => q.beta, fmt: (v) => formatNumber(v as number | null) },
  { label: 'Div Yield', get: (q) => q.dividendYield, fmt: (v) => formatRatioPercent(v as number | null) },
  { label: 'Div Growth', get: (q) => q.dividendGrowth, fmt: (v) => formatRatioPercent(v as number | null) },
  { label: 'Daily', get: (q) => q.gain.daily, fmt: (v) => formatGain(v as number | null), highlightHighestReturn: true, gain: true },
  { label: 'Monthly', get: (q) => q.gain.monthly, fmt: (v) => formatGain(v as number | null), highlightHighestReturn: true, gain: true },
  { label: 'YTD', get: (q) => q.gain.ytd, fmt: (v) => formatGain(v as number | null), highlightHighestReturn: true, gain: true },
  { label: '1Y', get: (q) => q.gain.yearly, fmt: (v) => formatGain(v as number | null), highlightHighestReturn: true, gain: true },
  { label: '5Y', get: (q) => q.gain.fiveYear, fmt: (v) => formatGain(v as number | null), highlightHighestReturn: true, gain: true },
  { label: '52W High', get: (q) => q.fiftyTwoWeekHigh, fmt: (v) => formatNumber(v as number | null) },
  { label: '52W Low', get: (q) => q.fiftyTwoWeekLow, fmt: (v) => formatNumber(v as number | null) },
  { label: 'Sector', get: (q) => q.sector, fmt: (v) => v != null ? String(v) : '—' },
  { label: 'Recommendation', get: (q) => q.recommendation, fmt: (v) => formatRecommendation(v as string | null) },
];

export interface CompareViewProps {
  symbols: string[];
  period: Period;
  currency?: string;
  range?: ComparisonRange;
  onRange?: (range: ComparisonRange) => void;
  onCommonHistory?: () => void;
}

export default function CompareView({ symbols, period, currency, range, onRange, onCommonHistory }: CompareViewProps) {
  const chartTheme = useChartTheme();
  // Weekly/monthly bars are dated at the start of the bucket. Use actual
  // daily closes for date selection, even when comparing long histories.
  const intraday = range ? !!range.times : period === '1d';
  const interval: Interval | undefined = intraday ? '5m'
    : range || ['5y', '10y', 'max'].includes(period) ? '1d' : undefined;
  const historyPeriod = useMemo(() => range ? { from: range.from, to: range.to } : period, [range, period]);
  const args = [historyPeriod, interval, undefined, currency] as const;

  // Six fixed hook slots; requests without a symbol stay disabled.
  const h0 = useStockHistory(symbols[0] ?? '', ...args);
  const h1 = useStockHistory(symbols[1] ?? '', ...args);
  const h2 = useStockHistory(symbols[2] ?? '', ...args);
  const h3 = useStockHistory(symbols[3] ?? '', ...args);
  const h4 = useStockHistory(symbols[4] ?? '', ...args);
  const h5 = useStockHistory(symbols[5] ?? '', ...args);
  const histories = [h0, h1, h2, h3, h4, h5];

  const {
    data: compareData,
    error: compareError,
    isLoading: compareLoading,
    isFetching: compareFetching,
    refetch: refetchCompare,
  } = useCompare(symbols, currency);

  const sources = useMemo(() => {
    const data = [h0.data, h1.data, h2.data, h3.data, h4.data, h5.data];
    return symbols.map((symbol, index) => {
      const request = createHistoryRequest(symbol, historyPeriod, interval, undefined, currency);
      const history = data[index];
      return { symbol, data: matchesHistoryRequest(history, request) ? history : undefined };
    });
  }, [symbols, historyPeriod, interval, currency, h0.data, h1.data, h2.data, h3.data, h4.data, h5.data]);
  const comparison = useMemo(() => commonComparison(sources.map(({ data }) => data?.prices ?? []), range?.times), [sources, range]);
  const chartSeries = sources.filter(({ data }) => data?.prices.length);
  const isFetching = histories.some((h) => h.isFetching);
  const missing = sources.filter(({ data }) => data && !data.prices.length).map(({ symbol }) => symbol);

  // Extract successful quotes from compare results
  const quotes = compareData?.filter((r): r is CompareResult & { data: Quote } => r.data != null).map((r) => r.data) ?? [];
  const provenanceItems = [
    ...quotes.map((quote) => quoteProvenance(quote, `${quote.symbol.toUpperCase()} quote inputs`)),
    ...chartSeries.map((source) => historyProvenance(source.data!, `${source.symbol.toUpperCase()} history`)),
  ];
  const statusMessages = new Map<string, string>();
  for (const result of compareData?.filter((r) => r.error != null) ?? []) {
    statusMessages.set(result.symbol.toUpperCase(), result.error ?? 'Failed to load quote');
  }
  for (const [index, source] of sources.entries()) {
    const { error, isFetching } = histories[index];
    if (source.data || isFetching) continue;
    const message = error instanceof Error
      ? error.message
      : error
        ? String(error)
        : 'No chart data available';
    const symbol = source.symbol.toUpperCase();
    if (!statusMessages.has(symbol)) {
      statusMessages.set(symbol, message);
    }
  }
  const errors = [...statusMessages.entries()].map(([symbol, error]) => ({ symbol, error }));

  const tableLoading = compareLoading;
  const compareErrorMessage = compareError instanceof Error
    ? compareError.message
    : compareError
      ? String(compareError)
      : null;

  return (
    <div className="space-y-4">
      <ComparisonChart
        symbols={symbols}
        period={period}
        range={range}
        comparison={comparison}
        loaded={chartSeries.length}
        missing={missing}
        fetching={isFetching}
        onRange={onRange}
        onCommonHistory={onCommonHistory}
      />

      <DataProvenanceBar
        items={provenanceItems}
        ariaLabel="Comparison market data provenance"
        coverageLabel={`${quotes.length}/${symbols.length} quotes · ${chartSeries.length}/${symbols.length} histories`}
        isRefreshing={compareFetching || isFetching}
      />

      {/* Error badges for failed symbols */}
      {errors.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {errors.map((r) => (
            <span key={r.symbol} className="rounded-full border border-danger/30 bg-danger/10 px-3 py-1 text-xs text-danger">
              {r.symbol}: {r.error}
            </span>
          ))}
        </div>
      )}

      {/* Comparison table */}
      {compareErrorMessage && !compareData ? (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-4 text-sm text-primary">
          <div className="font-medium">Unable to load comparison data</div>
          <div className="mt-1 break-words text-danger">{compareErrorMessage}</div>
          <button
            type="button"
            onClick={() => { void refetchCompare(); }}
            className="mt-3 rounded-lg border border-danger/40 px-3 py-1.5 font-medium text-primary outline-none transition-colors hover:bg-danger/10 focus-visible:ring-2 focus-visible:ring-accent"
          >
            Retry comparison
          </button>
        </div>
      ) : tableLoading ? (
        <div className="flex h-32 items-center justify-center rounded-xl border border-border bg-surface-raised">
          <div role="status" aria-label="Loading comparison data" className="h-8 w-8 animate-spin rounded-full border-2 border-border-strong border-t-accent" />
        </div>
      ) : quotes.length > 0 ? (
        <div role="region" aria-label="Scrollable stock comparison table" tabIndex={0} className="overflow-x-auto rounded-xl border border-border bg-surface-raised shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <div className="border-b border-border px-3 py-2 text-xs text-muted">
            Highlights mark only the highest return for each performance period; valuation, size and income metrics remain neutral.
          </div>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border bg-surface/60">
                <th className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-muted font-medium">Metric</th>
                {quotes.map((q) => {
                  const idx = Math.max(0, symbols.findIndex((s) => s.toLowerCase() === q.symbol.toLowerCase()));
                  return (
                    <th
                      key={q.symbol}
                      aria-label={q.name ? `${q.symbol.toUpperCase()} ${q.name}` : q.symbol.toUpperCase()}
                      className="px-3 py-2 text-right font-medium text-primary"
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: chartTheme.compareColors[idx % chartTheme.compareColors.length] }}
                        />
                        {q.symbol.toUpperCase()}
                      </span>
                      {q.name && <span aria-hidden="true" className="hidden text-xs text-muted font-normal sm:block">{q.name}</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {METRICS.map((m) => {
                const values = quotes.map((q) => m.get(q));
                const highestReturnIdx = m.highlightHighestReturn && quotes.length > 1
                  ? findBestIdx(values, 'max')
                  : -1;
                return (
                  <tr key={m.label} className="border-b border-border/60 hover:bg-surface/60">
                    <td className="sticky left-0 z-10 bg-surface-raised px-3 py-1.5 text-muted">{m.label}</td>
                    {values.map((v, i) => {
                      const formatted = m.fmt(v);
                      const isHighestReturn = i === highestReturnIdx;
                      const gainColor = m.gain && typeof v === 'number' && Number.isFinite(v) ? (v >= 0 ? 'text-up' : 'text-down') : 'text-secondary';
                      return (
                        <td
                          key={i}
                          title={isHighestReturn ? 'Highest period return in this comparison' : undefined}
                          className={`whitespace-nowrap px-3 py-1.5 text-right ${isHighestReturn ? 'bg-highlight/10 font-semibold text-highlight' : gainColor}`}
                        >
                          {formatted}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface-raised px-4 py-6 text-center text-sm text-secondary">
          No comparison data returned for the selected symbols
        </div>
      )}
    </div>
  );
}
