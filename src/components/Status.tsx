/** Etykieta statusu i arkusz szybkiej zmiany statusu. */
import { JOB_STATUSES, STATUS_LABELS, type JobStatus } from '../db/types';
import { Dialog } from './Dialog';
import { Icon } from './Icon';

// Pary kolorów sprawdzone pod kontrast AA (ciemny tekst na jasnym tle).
export const STATUS_STYLES: Record<JobStatus, string> = {
  nowe: 'bg-sky-100 text-sky-900',
  wycena: 'bg-violet-100 text-violet-900',
  w_trakcie: 'bg-amber-100 text-amber-900',
  zakonczone: 'bg-green-100 text-green-900',
  rozliczone: 'bg-slate-200 text-slate-900',
  anulowane: 'bg-red-100 text-red-900',
};

export function StatusChip({ status }: { status: JobStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-bold ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function StatusSheet({
  open,
  current,
  onPick,
  onClose,
}: {
  open: boolean;
  current: JobStatus;
  onPick: (s: JobStatus) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} title="Zmień status" onClose={onClose} sheet>
      <ul className="grid grid-cols-2 gap-3">
        {JOB_STATUSES.map((s) => (
          <li key={s}>
            <button
              className={`btn w-full justify-between border-2 ${s === current ? 'border-brand-700' : 'border-transparent'} ${STATUS_STYLES[s]}`}
              aria-pressed={s === current}
              onClick={() => onPick(s)}
            >
              {STATUS_LABELS[s]}
              {s === current && <Icon name="check" />}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
