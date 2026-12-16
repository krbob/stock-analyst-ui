import { useEffect, useId, useRef, useState } from 'react';
import { createChart, LineSeries, type IChartApi, type LogicalRange } from 'lightweight-charts';
import type { Period } from '../api/types';
import { useChartTheme } from '../hooks/useChartTheme';
import { buildChartOptions } from '../lib/chart-theme';
import { formatRange, type ComparisonRange } from '../lib/date-range';
import { formatPercent } from '../lib/format';
import { describeComparisonChart } from './chart-accessibility';
import { visibleWindow, zoomWindow, type ChartWindow, type commonComparison } from './compare-utils';

interface Props {
  symbols: string[];
  period: Period;
  range?: ComparisonRange;
  comparison: ReturnType<typeof commonComparison>;
  loaded: number;
  missing: string[];
  fetching: boolean;
  onRange?: (range: ComparisonRange) => void;
  onCommonHistory?: () => void;
}

const button = 'rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 font-medium text-secondary hover:text-primary focus-visible:outline-accent disabled:opacity-50';

export default function ComparisonChart({ symbols, period, range, comparison, loaded, missing, fetching, onRange, onCommonHistory }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [hover, setHover] = useState<number>();
  const [viewport, setViewport] = useState<ChartWindow>();
  const [drag, setDrag] = useState<ChartWindow>();
  const theme = useChartTheme();
  const descriptionId = useId();

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !comparison) return;
    const options = buildChartOptions(theme);
    const chart = createChart(container, {
      ...options,
      autoSize: true,
      timeScale: {
        ...options.timeScale,
        timeVisible: comparison.intraday,
        secondsVisible: false,
        minBarSpacing: 0.001,
        fixLeftEdge: true,
        fixRightEdge: true,
        lockVisibleTimeRangeOnResize: true,
      },
    });
    chartRef.current = chart;
    comparison.series.forEach((points, i) => {
      chart.addSeries(LineSeries, {
        color: theme.compareColors[i % theme.compareColors.length],
        lineWidth: 2,
        priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(2) + '%' },
      }).setData(points);
    });
    const scale = chart.timeScale();
    const updateViewport = (logical: LogicalRange | null) => {
      if (!logical) return;
      const next = visibleWindow(logical, comparison.observations.length);
      setViewport((prev) => prev?.from === next.from && prev.to === next.to ? prev : next);
    };
    scale.subscribeVisibleLogicalRangeChange(updateViewport);
    scale.fitContent();
    chart.subscribeCrosshairMove(({ logical }) => setHover(logical ?? undefined));

    return () => {
      scale.unsubscribeVisibleLogicalRangeChange(updateViewport);
      chart.remove();
      chartRef.current = null;
      setViewport(undefined);
      setDrag(undefined);
      setHover(undefined);
    };
  }, [comparison, theme]);

  const count = comparison?.observations.length ?? 0;
  const full = { from: 0, to: count - 1 };
  const view = viewport ?? full;
  const zoomed = view.from > 0 || view.to < full.to;
  const zoom = (factor: number) => chartRef.current?.timeScale().setVisibleLogicalRange(zoomWindow(view, count, factor));
  const bounds = ({ from, to }: ChartWindow): ComparisonRange => {
    const first = comparison!.observations[from];
    const last = comparison!.observations[to];
    const times = first.timestamp != null && last.timestamp != null
      ? { start: first.timestamp, end: last.timestamp } : undefined;
    return { from: first.date, to: last.date, times };
  };
  const selected = comparison && view.to > view.from && view.to < count ? bounds(view) : null;
  const actual = comparison ? formatRange(bounds(full)) : null;
  const requested = range ? formatRange(range) : null;
  const description = describeComparisonChart(symbols, loaded, actual ?? requested ?? period);
  const point = hover != null ? comparison?.series[0][hover] : undefined;

  // Select a span with the mouse at full scale. Keep native panning once
  // zoomed, and leave touch gestures and the chart axes to Lightweight Charts.
  function dragPosition(clientX: number) {
    const scale = chartRef.current!.timeScale();
    return Math.max(0, Math.min(scale.width(), clientX - containerRef.current!.getBoundingClientRect().left));
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-chart-bg shadow-sm">
      {comparison && (
        <div className="border-b border-border bg-surface-raised px-3 py-2 tabular-nums" aria-live="polite">
          <div className="text-xs text-muted">
            {requested && requested !== actual && <span>Selected {requested} · </span>}
            {symbols.length > 1 ? 'Common history' : 'History'} · {actual}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {symbols.map((symbol, i) => (
              <span key={symbol} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.compareColors[i % theme.compareColors.length] }} />
                {symbol.toUpperCase()}
                <strong className="font-semibold">{formatPercent(comparison.returns[i], { signed: true })}</strong>
              </span>
            ))}
            {symbols.length > 1 && (
              <span className="text-xs text-secondary">
                {symbols.length > 2 ? 'Best–worst gap' : 'Gap'} {comparison.gap.toFixed(3)} pp
              </span>
            )}
          </div>
        </div>
      )}
      <div className="relative">
        {drag && (
          <div className="pointer-events-none absolute inset-y-0 z-10 border-x border-accent bg-accent/15"
            style={{ left: Math.min(drag.from, drag.to), width: Math.abs(drag.to - drag.from) }} />
        )}
        {!drag && comparison && point && hover != null && (
          <div aria-hidden="true" className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex w-fit max-w-[95%] flex-wrap gap-x-3 rounded-lg border border-border bg-surface-raised/95 px-2 py-1 text-xs tabular-nums">
            <span className="text-secondary">{typeof point.time === 'number'
              ? new Date(point.time * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
              : comparison.observations[hover].date}</span>
            {symbols.map((symbol, i) => (
              <span key={symbol}>{symbol} {formatPercent(comparison.series[i][hover].value, { signed: true })}</span>
            ))}
          </div>
        )}
        <div
          ref={containerRef}
          role="img"
          tabIndex={0}
          aria-label={`Percentage comparison chart for ${symbols.map((symbol) => symbol.toUpperCase()).join(', ')}`}
          aria-describedby={descriptionId}
          onPointerDown={(event) => {
            const scale = chartRef.current?.timeScale();
            if (!scale || zoomed || event.pointerType !== 'mouse' || event.button !== 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX - rect.left > scale.width() || event.clientY > rect.bottom - scale.height()) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            const x = dragPosition(event.clientX);
            setDrag({ from: x, to: x });
          }}
          onPointerMove={(event) => {
            if (drag && chartRef.current) setDrag({ ...drag, to: dragPosition(event.clientX) });
          }}
          onLostPointerCapture={() => setDrag(undefined)}
          onPointerUp={(event) => {
            const scale = chartRef.current?.timeScale();
            if (!drag || !scale) return;
            setDrag(undefined);
            const x = dragPosition(event.clientX);
            if (Math.abs(x - drag.from) < 6) return;
            const a = scale.coordinateToLogical(drag.from);
            const b = scale.coordinateToLogical(x);
            if (a == null || b == null) return;
            const from = Math.max(0, Math.min(a, b));
            const to = Math.min(count - 1, Math.max(a, b));
            if (from < to) scale.setVisibleLogicalRange({ from, to });
          }}
          className="h-[260px] w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:h-[400px]"
        />
        {!comparison && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-chart-bg px-4 text-center text-sm text-secondary">
            {fetching ? (
              <div role="status" aria-label="Loading comparison chart data" className="h-8 w-8 animate-spin rounded-full border-2 border-border-strong border-t-accent" />
            ) : (
              <>
                <p role="status">{missing.length
                  ? `No history for ${missing.join(', ')} in ${requested ?? 'the selected period'}.`
                  : loaded === symbols.length
                    ? 'At least two common price points are needed for a comparison.'
                    : 'No chart data available for the selected symbols'}</p>
                {onCommonHistory && (range || period !== 'max') && (
                  <button type="button" className={button} onClick={onCommonHistory}>Show common history</button>
                )}
              </>
            )}
          </div>
        )}
        <p id={descriptionId} className="sr-only">{description}</p>
      </div>
      {comparison && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border bg-surface px-2.5 py-2 text-xs">
          <button type="button" className={button} disabled={!zoomed} aria-label="Zoom out" onClick={() => zoom(1.6)}>−</button>
          <button type="button" className={button} disabled={view.to - view.from < 2} aria-label="Zoom in" onClick={() => zoom(0.6)}>+</button>
          {!zoomed && count > 2 && (
            <span className="ml-1 text-muted">
              <span className="hidden sm:pointer-fine:inline">Drag across the chart or </span>
              <span className="sm:pointer-fine:lowercase">Zoom in to select a range</span>
            </span>
          )}
          {zoomed && (
            <>
              <button type="button" className={button} onClick={() => chartRef.current?.timeScale().fitContent()}>Reset zoom</button>
              {selected && onRange && (
                <>
                  <span className="px-1 text-secondary">View · {formatRange(selected)}</span>
                  <button type="button" className="ml-auto rounded-lg bg-accent px-3 py-2 font-medium text-accent-foreground focus-visible:outline-accent"
                    onClick={() => onRange(selected)}>Compare visible range</button>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
