/**
 * Timer pracy: start / pauza / zakończ, lista sesji, ręczna korekta i dodawanie sesji.
 * Stan timera jest w bazie (sesja ze stop = null), więc przetrwa zamknięcie aplikacji.
 */
import { useState } from 'react';
import type { Job, TimeEntry } from '../db/types';
import { deleteTimeEntry, restoreTimeEntry, saveTimeEntry, setJobStatus, restoreJobStatus, startTimer, stopTimer } from '../db/repo';
import { useNow } from '../hooks/useNow';
import { entryDuration, formatClock, formatDuration, fromDateTimeLocal, runningEntry, toDateTimeLocal, totalDuration, validateEntryRange } from '../lib/time';
import { formatDate, formatTime } from '../lib/format';
import { humanError } from '../lib/errors';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { Dialog } from '../components/Dialog';
import { TextField } from '../components/Field';

interface EditState {
  id?: string;
  start: string;
  stop: string;
  note: string;
  error?: string;
}

export function TimerPanel({ job, entries }: { job: Job; entries: TimeEntry[] }) {
  const toast = useToast();
  const running = runningEntry(entries);
  const now = useNow(!!running);
  const total = totalDuration(entries, now);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<void>, errMsg: string) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(humanError(e, errMsg));
    } finally {
      setBusy(false);
    }
  }

  const toggle = () =>
    act(async () => {
      if (running) {
        await stopTimer(job.id);
        toast.show('Pauza. Czas zapisany.');
      } else {
        const stopped = await startTimer(job.id);
        toast.show(stopped.length ? 'Start. Zatrzymano timer innego zlecenia.' : 'Start pracy.');
      }
    }, 'Nie udało się przełączyć timera.');

  const finish = () =>
    act(async () => {
      await stopTimer(job.id);
      const prev = await setJobStatus(job.id, 'zakonczone');
      toast.show('Praca zakończona, zlecenie oznaczone jako zakończone.', {
        undo: prev ? () => restoreJobStatus(job.id, prev) : undefined,
      });
    }, 'Nie udało się zakończyć pracy.');

  async function saveEdit() {
    if (!edit) return;
    const start = fromDateTimeLocal(edit.start);
    const stop = fromDateTimeLocal(edit.stop);
    const error = validateEntryRange(start, stop);
    if (error) {
      setEdit({ ...edit, error });
      return;
    }
    try {
      await saveTimeEntry({ jobId: job.id, start: start!, stop: stop!, note: edit.note.trim() }, edit.id);
      setEdit(null);
      toast.show(edit.id ? 'Poprawiono sesję.' : 'Dodano sesję.');
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  async function remove(id: string) {
    try {
      const removed = await deleteTimeEntry(id);
      setEdit(null);
      toast.show('Usunięto sesję.', { undo: removed ? () => restoreTimeEntry(removed) : undefined });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  const sorted = [...entries].sort((a, b) => b.start - a.start);

  return (
    <section aria-label="Czas pracy">
      <div className="card mb-3 text-center">
        <p className="text-sm font-semibold text-slate-700">{running ? 'Bieżąca sesja' : 'Łącznie przepracowano'}</p>
        <p className="my-1 font-mono text-5xl font-bold tabular-nums" aria-live="off">
          {formatClock(running ? entryDuration(running, now) : total)}
        </p>
        {running && <p className="text-slate-700">Łącznie: {formatDuration(total)}</p>}
        {job.estimatedHours !== null && (
          <p className="text-sm text-slate-700">Szacowano: {String(job.estimatedHours).replace('.', ',')} h</p>
        )}
        <div className="mt-4 flex gap-3">
          <button
            className={`btn flex-1 text-xl text-white ${running ? 'bg-amber-700 active:bg-amber-800' : 'bg-green-700 active:bg-green-800'} min-h-16`}
            onClick={toggle}
            disabled={busy}
          >
            <Icon name={running ? 'pause' : 'play'} className="h-7 w-7" />
            {running ? 'Pauza' : entries.length ? 'Wznów' : 'Start'}
          </button>
          {(running || entries.length > 0) && job.status !== 'zakonczone' && job.status !== 'rozliczone' && (
            <button className="btn-secondary min-h-16 flex-1" onClick={finish} disabled={busy}>
              <Icon name="stop" /> Zakończ pracę
            </button>
          )}
        </div>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg font-bold">Sesje ({entries.length})</h3>
        <button
          className="btn-ghost text-brand-700"
          onClick={() => {
            const end = Date.now();
            setEdit({ start: toDateTimeLocal(end - 3_600_000), stop: toDateTimeLocal(end), note: '' });
          }}
        >
          <Icon name="plus" /> Dodaj ręcznie
        </button>
      </div>

      {sorted.length === 0 ? (
        <p className="card text-slate-700">Brak sesji. Naciśnij „Start”, gdy zaczynasz pracę.</p>
      ) : (
        <ul className="card divide-y divide-slate-200 p-0">
          {sorted.map((e) => (
            <li key={e.id}>
              <button
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-slate-50 disabled:opacity-100"
                disabled={e.stop === null}
                onClick={() => setEdit({ id: e.id, start: toDateTimeLocal(e.start), stop: toDateTimeLocal(e.stop!), note: e.note })}
                aria-label={e.stop === null ? 'Sesja trwa' : `Edytuj sesję z ${formatDate(e.start)}`}
              >
                <span className="flex-1">
                  <span className="block font-semibold">
                    {formatDate(e.start)}, {formatTime(e.start)}–{e.stop ? formatTime(e.stop) : 'teraz'}
                  </span>
                  {e.note && <span className="block text-sm text-slate-700">{e.note}</span>}
                </span>
                <span className="font-bold tabular-nums">{formatDuration(entryDuration(e, now))}</span>
                {e.stop !== null && <Icon name="edit" className="h-5 w-5 text-slate-600" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={edit !== null} title={edit?.id ? 'Popraw sesję' : 'Dodaj sesję'} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <TextField label="Początek" type="datetime-local" value={edit.start} onChange={(e) => setEdit({ ...edit, start: e.target.value, error: undefined })} />
            <TextField label="Koniec" type="datetime-local" value={edit.stop} onChange={(e) => setEdit({ ...edit, stop: e.target.value, error: undefined })} />
            <TextField label="Notatka" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} maxLength={200} />
            {edit.error && (
              <p className="mb-3 font-semibold text-red-700" role="alert">
                {edit.error}
              </p>
            )}
            <div className="flex gap-3">
              {edit.id && (
                <button className="btn-danger" aria-label="Usuń sesję" onClick={() => remove(edit.id!)}>
                  <Icon name="trash" />
                </button>
              )}
              <button className="btn-secondary flex-1" onClick={() => setEdit(null)}>
                Anuluj
              </button>
              <button className="btn-primary flex-1" onClick={saveEdit}>
                Zapisz
              </button>
            </div>
          </>
        )}
      </Dialog>
    </section>
  );
}
