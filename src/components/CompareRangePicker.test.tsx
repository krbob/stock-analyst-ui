import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { previousPeriod } from '../lib/date-range';
import CompareRangePicker from './CompareRangePicker';

afterEach(cleanup);

function setup() {
  const onRange = vi.fn();
  const onCommonHistory = vi.fn();
  render(<CompareRangePicker onRange={onRange} onCommonHistory={onCommonHistory} />);
  const dialog = document.querySelector('dialog')!;
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Custom dates' }));
  open();
  return { onRange, onCommonHistory, open };
}

describe('comparison dates', () => {
  it('calculates completed calendar periods across year boundaries and leap years', () => {
    const jan = new Date(2026, 0, 1);
    expect(previousPeriod('year', jan)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(previousPeriod('quarter', jan)).toEqual({ from: '2025-10-01', to: '2025-12-31' });
    expect(previousPeriod('month', new Date(2024, 2, 1))).toEqual({ from: '2024-02-01', to: '2024-02-29' });
  });

  it('offers completed periods, a specific calendar year and all common history', () => {
    const { onRange, onCommonHistory, open } = setup();
    fireEvent.click(screen.getByText('Previous quarter'));
    expect(onRange).toHaveBeenCalledWith(previousPeriod('quarter', new Date()));
    open();
    fireEvent.change(screen.getByLabelText('Calendar year'), { target: { value: '2020' } });
    expect(onRange).toHaveBeenLastCalledWith({ from: '2020-01-01', to: '2020-12-31' });
    open();
    fireEvent.click(screen.getByText('Common history'));
    expect(onCommonHistory).toHaveBeenCalledOnce();
  });

  it('validates dates and commits edits only on Apply', () => {
    const { onRange, open } = setup();
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2020-04-15' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2020-04-01' } });
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.getByText('Apply')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2020-04-23' } });
    expect(onRange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Apply'));
    expect(onRange).toHaveBeenCalledWith({ from: '2020-04-15', to: '2020-04-23' });
    open();
    fireEvent.click(screen.getByText('Cancel'));
    expect(onRange).toHaveBeenCalledOnce();
  });
});
