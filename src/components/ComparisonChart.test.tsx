import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ComparisonChart from './ComparisonChart';
import { commonComparison, type ChartWindow } from './compare-utils';

const chart = vi.hoisted(() => ({
  setData: vi.fn(),
  remove: vi.fn(),
  fitContent: vi.fn(),
  setVisibleLogicalRange: vi.fn(),
  subscribeVisibleLogicalRangeChange: vi.fn<(fn: (range: ChartWindow) => void) => void>(),
  unsubscribeVisibleLogicalRangeChange: vi.fn(),
  subscribeCrosshairMove: vi.fn<(fn: (data: { logical: number }) => void) => void>(),
}));

vi.mock('lightweight-charts', () => ({
  LineSeries: 'LineSeries',
  createChart: () => ({ ...chart, addSeries: () => chart, timeScale: () => chart }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('keeps returns fixed on hover and zoom, then sends both visible dates on confirmation', () => {
  const onRange = vi.fn();
  const prices = (step: number) => Array.from({ length: 10 }, (_, i) => ({
    date: '2025-01-' + String(i + 1).padStart(2, '0'),
    close: 100 + i * step, open: 100, high: 120, low: 90, volume: 1, dividend: 0,
  }));
  const comparison = commonComparison([prices(1), prices(2)]);
  const { unmount } = render(<ComparisonChart symbols={['A', 'B']} comparison={comparison} period="6mo"
    loaded={2} missing={[]} fetching={false} onRange={onRange} />);
  expect(screen.getByText('Gap 9.000 pp')).toBeVisible();
  expect(screen.queryByText('Compare visible range')).toBeNull();
  act(() => chart.subscribeCrosshairMove.mock.calls[0][0]({ logical: 4 }));
  expect(screen.getByText('2025-01-05')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Zoom in'));
  expect(chart.setVisibleLogicalRange).toHaveBeenCalledWith({ from: 2, to: 7 });
  const update = chart.subscribeVisibleLogicalRangeChange.mock.calls[0][0];
  act(() => update({ from: 2, to: 7 }));
  expect(screen.getByText('+9.00%')).toBeVisible();
  expect(screen.getByText('+18.00%')).toBeVisible();
  expect(chart.setData).toHaveBeenCalledTimes(2);
  expect(onRange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Compare visible range'));
  expect(onRange).toHaveBeenCalledWith({ from: '2025-01-03', to: '2025-01-08' });
  fireEvent.click(screen.getByLabelText('Zoom out'));
  fireEvent.click(screen.getByText('Reset zoom'));
  expect(chart.fitContent).toHaveBeenCalledTimes(2);
  unmount();
  expect(chart.unsubscribeVisibleLogicalRangeChange).toHaveBeenCalledWith(update);
  expect(chart.remove).toHaveBeenCalledOnce();
});
