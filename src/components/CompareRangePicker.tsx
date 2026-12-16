import { useId, useRef, useState } from 'react';
import type { DateRange } from '../api/types';
import { calendarYear, formatRange, localDate, previousPeriod, validRange, type ComparisonRange } from '../lib/date-range';

interface Props {
  range?: ComparisonRange;
  onRange: (range: DateRange) => void;
  onCommonHistory: () => void;
}

const button = 'rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-secondary hover:text-primary hover:border-border-strong focus-visible:outline-accent';
const field = 'mt-1 block min-w-0 w-full rounded-lg border border-border-strong bg-surface px-2 py-2 text-primary focus-visible:outline-accent sm:text-sm';

export default function CompareRangePicker({ range, onRange, onCommonHistory }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const today = new Date();
  const lastYear = today.getFullYear() - 1;
  const [draft, setDraft] = useState<DateRange>(() => previousPeriod('year', today));

  function apply(next: DateRange) {
    dialog.current?.close();
    onRange(next);
  }

  return (
    <>
      <button
        type="button"
        title="Custom dates"
        aria-haspopup="dialog"
        aria-label={range ? `Custom dates, ${formatRange(range)}` : 'Custom dates'}
        onClick={() => {
          setDraft(range && !range.times ? range : previousPeriod('year', new Date()));
          dialog.current?.showModal();
        }}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium focus-visible:outline-accent sm:px-2.5 sm:text-sm ${range
          ? 'border-accent bg-accent text-accent-foreground'
          : 'border-border bg-surface text-secondary hover:text-primary'}`}
      >
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 3v4m10-4v4M3 11h18" />
        </svg>
        <span className="hidden min-[440px]:inline">Custom</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="m-auto w-[min(28rem,94vw)] rounded-xl border border-border bg-surface-raised p-4 text-primary shadow-xl backdrop:bg-black/40 sm:p-5"
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current?.close();
        }}
      >
        <h2 id={title} className="mb-3 text-base font-semibold">Comparison dates</h2>
        <div className="grid grid-cols-2 gap-2">
          {(['year', 'quarter', 'month'] as const).map((unit) => (
            <button type="button" className={button} key={unit} onClick={() => apply(previousPeriod(unit, today))}>
              Previous {unit}
            </button>
          ))}
          <button type="button" className={button} onClick={() => { dialog.current?.close(); onCommonHistory(); }}>
            Common history
          </button>
        </div>
        <label className="mt-3 flex items-center justify-between gap-2 text-sm text-secondary">
          Calendar year
          <select
            className="rounded-lg border border-border bg-surface px-2 py-2 text-primary focus-visible:outline-accent sm:text-sm"
            value=""
            onChange={(event) => apply(calendarYear(Number(event.target.value)))}
          >
            <option value="" disabled>Select year</option>
            {Array.from({ length: lastYear - 1899 }, (_, i) => <option key={i}>{lastYear - i}</option>)}
          </select>
        </label>
        <form className="mt-4 border-t border-border pt-3" onSubmit={(event) => {
          event.preventDefault();
          if (validRange(draft)) apply(draft);
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['from', 'to'] as const).map((key) => (
              <label key={key} className="min-w-0 text-sm text-secondary">
                {key === 'from' ? 'From' : 'To'}
                <input type="date" required className={field} max={localDate(today)} value={draft[key]}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
              </label>
            ))}
          </div>
          {draft.from && draft.to && !validRange(draft) && (
            <p role="alert" className="mt-2 text-xs text-danger">Choose an end date after the start date.</p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={button} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={!validRange(draft)} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground focus-visible:outline-accent disabled:opacity-50">
              Apply
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
