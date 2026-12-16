import type { DateRange } from '../api/types';

export interface ComparisonRange extends DateRange {
  // The history API accepts calendar dates. Keep five-minute selections
  // within the trading day as UTC seconds, independent of browser timezone.
  times?: { start: number; end: number };
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validRange({ from, to }: DateRange): boolean {
  return validDate(from) && validDate(to) && from < to;
}

export function parseComparisonRange(params: URLSearchParams): ComparisonRange | undefined {
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  if (validRange({ from, to })) return { from, to };
  if (from !== to || !validDate(from) || !params.has('start') || !params.has('end')) return;
  const start = Number(params.get('start'));
  const end = Number(params.get('end'));
  const dayStart = Date.parse(from) / 1000;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start < end &&
      start >= dayStart - 86400 && end < dayStart + 2 * 86400 && end - start < 86400) {
    return { from, to, times: { start, end } };
  }
}

// Use the user's calendar day for presets. Keep wire dates as YYYY-MM-DD
// throughout, including across daylight-saving and year boundaries.
export function localDate(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

export function calendarYear(year: number): DateRange {
  return { from: year + '-01-01', to: year + '-12-31' };
}

export function previousPeriod(unit: 'month' | 'quarter' | 'year', today: Date): DateRange {
  const year = today.getFullYear();
  if (unit === 'year') return calendarYear(year - 1);
  const months = unit === 'quarter' ? 3 : 1;
  const current = Math.floor(today.getMonth() / months) * months;
  return {
    from: localDate(new Date(year, current - months, 1)),
    to: localDate(new Date(year, current, 0)),
  };
}

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function formatRange({ from, to, times }: ComparisonRange): string {
  if (times) {
    const clock = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 16);
    return `${day.format(new Date(from))} · ${clock(times.start)}–${clock(times.end)} UTC`;
  }
  return day.formatRange(new Date(from), new Date(to));
}
