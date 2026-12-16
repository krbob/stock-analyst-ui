import type { DateRange } from '../api/types';

export interface ComparisonRange extends DateRange {
  // The history API accepts trading dates. Keep the exact bar bounds in UTC seconds.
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

function tradingTime(raw: string | null, date: string): number | undefined {
  if (!raw || !/^-?\d+$/.test(raw)) return;
  const seconds = Number(raw);
  // The exchange date can differ from UTC. Allow offsets from UTC−12 to UTC+14.
  const offset = seconds - Date.parse(date) / 1000;
  if (Number.isSafeInteger(seconds) && offset >= -14 * 3600 && offset < 36 * 3600) return seconds;
}

export function parseComparisonRange(params: URLSearchParams): ComparisonRange | undefined {
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  if (!params.has('start') && !params.has('end')) {
    return validRange({ from, to }) ? { from, to } : undefined;
  }
  if (!validDate(from) || !validDate(to) || from > to) return;
  const start = tradingTime(params.get('start'), from);
  const end = tradingTime(params.get('end'), to);
  if (start == null || end == null || start >= end) return;
  if (from === to && end - start >= 86400) return;
  return { from, to, times: { start, end } };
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
const instant = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
});

export function formatRange({ from, to, times }: ComparisonRange): string {
  if (times) {
    return instant.formatRange(times.start * 1000, times.end * 1000) + ' UTC';
  }
  return day.formatRange(new Date(from), new Date(to));
}
