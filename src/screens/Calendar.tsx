/** Kalendarz zleceń: widok dnia i tygodnia, przejścia między okresami, szybkie dodanie zlecenia na dany dzień. */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import type { Job } from '../db/types';
import { BottomNav, Header, Loading, Page } from '../components/Layout';
import { StatusChip } from '../components/Status';
import { Icon } from '../components/Icon';
import { jobsOnDay, weekDays } from '../lib/calendar';
import { addDays, startOfDay } from '../lib/time';
import { formatTime } from '../lib/format';

type Mode = 'dzien' | 'tydzien';
const memory: { mode: Mode; day: number } = { mode: 'tydzien', day: startOfDay(Date.now()) };

const dayName = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
const dayShort = new Intl.DateTimeFormat('pl-PL', { weekday: 'short' });
const monthYear = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' });

function newJobHref(day: number): string {
  const d = new Date(day);
  d.setHours(8, 0, 0, 0); // domyślnie 8:00
  return `#/zlecenia/nowe?termin=${d.getTime()}`;
}

function JobRow({ job, clientName }: { job: Job; clientName?: string }) {
  return (
    <li>
      <a href={`#/zlecenia/${job.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-slate-50">
        <span className="w-14 shrink-0 text-lg font-bold tabular-nums">{formatTime(job.scheduledAt!)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{job.title}</span>
          {(clientName || job.address) && <span className="block truncate text-sm text-slate-700">{[clientName, job.address].filter(Boolean).join(' · ')}</span>}
        </span>
        <StatusChip status={job.status} />
      </a>
    </li>
  );
}

export function Calendar({ path }: { path: string }) {
  const [mode, setModeState] = useState<Mode>(memory.mode);
  const [day, setDayState] = useState(memory.day);
  const setMode = (m: Mode) => setModeState((memory.mode = m));
  const setDay = (d: number) => setDayState((memory.day = d));

  const data = useLiveQuery(async () => {
    const [jobs, clients] = await Promise.all([db.jobs.toArray(), db.clients.toArray()]);
    return { jobs, names: new Map(clients.map((c) => [c.id, c.name])), unscheduled: jobs.filter((j) => j.scheduledAt === null && ['nowe', 'wycena', 'w_trakcie'].includes(j.status)).length };
  });

  const today = startOfDay(Date.now());
  const days = mode === 'dzien' ? [day] : weekDays(day);
  const step = mode === 'dzien' ? 1 : 7;

  return (
    <>
      <Header title="Kalendarz" />
      <Page>
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-200 p-1" role="group" aria-label="Widok">
          {(['dzien', 'tydzien'] as const).map((m) => (
            <button key={m} aria-pressed={mode === m} className={`min-h-12 rounded-lg font-bold ${mode === m ? 'bg-white text-brand-700 shadow' : 'text-slate-800'}`} onClick={() => setMode(m)}>
              {m === 'dzien' ? 'Dzień' : 'Tydzień'}
            </button>
          ))}
        </div>

        <div className="mb-3 flex items-center gap-2">
          <button className="btn-secondary min-w-12 px-2" aria-label={mode === 'dzien' ? 'Poprzedni dzień' : 'Poprzedni tydzień'} onClick={() => setDay(addDays(day, -step))}>
            <Icon name="back" />
          </button>
          <p className="flex-1 text-center font-bold first-letter:uppercase" aria-live="polite">
            {mode === 'dzien' ? dayName.format(day) : monthYear.format(days[3])}
          </p>
          <button className="btn-secondary min-w-12 px-2" aria-label={mode === 'dzien' ? 'Następny dzień' : 'Następny tydzień'} onClick={() => setDay(addDays(day, step))}>
            <Icon name="back" className="h-6 w-6 rotate-180" />
          </button>
        </div>
        {startOfDay(day) !== today && (
          <button className="btn-ghost mb-2 w-full text-brand-700" onClick={() => setDay(today)}>
            Wróć do dzisiaj
          </button>
        )}

        {mode === 'tydzien' && (
          <div className="mb-3 grid grid-cols-7 gap-1" role="group" aria-label="Dni tygodnia">
            {days.map((d) => {
              const count = data ? jobsOnDay(data.jobs, d).length : 0;
              return (
                <button
                  key={d}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-xl text-sm ${d === today ? 'bg-brand-700 text-white' : 'bg-white'}`}
                  onClick={() => {
                    setDay(d);
                    setMode('dzien');
                  }}
                  aria-label={`${dayName.format(d)}, zleceń: ${count}`}
                >
                  <span className="font-semibold">{dayShort.format(d)}</span>
                  <span className="text-lg font-bold">{new Date(d).getDate()}</span>
                  {count > 0 && <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${d === today ? 'bg-white' : 'bg-brand-700'}`} />}
                </button>
              );
            })}
          </div>
        )}

        {!data ? (
          <Loading />
        ) : (
          days.map((d) => {
            const list = jobsOnDay(data.jobs, d);
            if (mode === 'tydzien' && list.length === 0) return null;
            return (
              <section key={d} className="mb-3" aria-label={dayName.format(d)}>
                <div className="mb-1 flex items-center justify-between">
                  <h2 className={`font-bold first-letter:uppercase ${d === today ? 'text-brand-700' : ''}`}>
                    {dayName.format(d)}
                    {d === today && ' (dziś)'}
                  </h2>
                  <a className="btn-ghost min-w-12 px-2 text-brand-700" href={newJobHref(d)} aria-label={`Dodaj zlecenie na ${dayName.format(d)}`}>
                    <Icon name="plus" />
                  </a>
                </div>
                {list.length === 0 ? (
                  <p className="card text-slate-700">Brak zleceń w tym dniu.</p>
                ) : (
                  <ul className="card divide-y divide-slate-200 p-0">
                    {list.map((j) => (
                      <JobRow key={j.id} job={j} clientName={j.clientId ? data.names.get(j.clientId) : undefined} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })
        )}
        {data && mode === 'tydzien' && days.every((d) => jobsOnDay(data.jobs, d).length === 0) && (
          <p className="card text-slate-700">Brak zleceń w tym tygodniu. Ustaw termin w zleceniu albo dodaj nowe przyciskiem + przy dniu (widok dnia).</p>
        )}
        {data && data.unscheduled > 0 && (
          <p className="mt-3 text-sm text-slate-700">
            Aktywne zlecenia bez terminu: {data.unscheduled}.{' '}
            <a className="font-semibold text-brand-700 underline" href="#/zlecenia">
              Pokaż listę
            </a>
          </p>
        )}
      </Page>
      <BottomNav path={path} />
    </>
  );
}
