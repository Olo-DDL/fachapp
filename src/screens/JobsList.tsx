/**
 * Lista zleceń: filtry statusu, wyszukiwarka, sortowanie, szybka zmiana statusu (1 tapnięcie),
 * wskaźnik działającego timera.
 */
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { JOB_STATUSES, STATUS_LABELS, type Job, type JobStatus } from '../db/types';
import { restoreJobStatus, setJobStatus } from '../db/repo';
import { BottomNav, EmptyState, Fab, Header, Loading, Page } from '../components/Layout';
import { StatusChip, StatusSheet } from '../components/Status';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { RemindersBanner } from '../components/RemindersBanner';
import { nextStatus } from '../lib/status';
import { formatDate, formatPLN } from '../lib/format';
import { humanError } from '../lib/errors';

type Filter = 'aktywne' | 'wszystkie' | JobStatus;
type Sort = 'zmiana' | 'termin' | 'tytul' | 'cena';

const ACTIVE: JobStatus[] = ['nowe', 'wycena', 'w_trakcie', 'zakonczone'];

// Zapamiętane między wejściami na ekran (w pamięci, bez localStorage).
const memory: { filter: Filter; sort: Sort; query: string } = { filter: 'aktywne', sort: 'zmiana', query: '' };

/** Czyste filtrowanie i sortowanie – eksportowane do ewentualnych testów. */
export function filterJobs(jobs: Job[], clientNames: Map<string, string>, filter: Filter, query: string, sort: Sort): Job[] {
  const q = query.trim().toLocaleLowerCase('pl');
  const list = jobs.filter((j) => {
    if (filter === 'aktywne' && !ACTIVE.includes(j.status)) return false;
    if (filter !== 'aktywne' && filter !== 'wszystkie' && j.status !== filter) return false;
    if (!q) return true;
    const hay = [j.title, j.description, j.address, j.clientId ? clientNames.get(j.clientId) ?? '' : '']
      .join(' ')
      .toLocaleLowerCase('pl');
    return hay.includes(q);
  });
  const collator = new Intl.Collator('pl');
  list.sort((a, b) => {
    switch (sort) {
      case 'termin':
        return (a.scheduledAt ?? Infinity) - (b.scheduledAt ?? Infinity);
      case 'tytul':
        return collator.compare(a.title, b.title);
      case 'cena':
        return (b.price ?? -1) - (a.price ?? -1);
      default:
        return b.updatedAt - a.updatedAt;
    }
  });
  return list;
}

export function JobsList({ path }: { path: string }) {
  const toast = useToast();
  const [filter, setFilterState] = useState<Filter>(memory.filter);
  const [sort, setSortState] = useState<Sort>(memory.sort);
  const [query, setQueryState] = useState(memory.query);
  const [sheetFor, setSheetFor] = useState<Job | null>(null);

  const setFilter = (f: Filter) => setFilterState((memory.filter = f));
  const setSort = (s: Sort) => setSortState((memory.sort = s));
  const setQuery = (q: string) => setQueryState((memory.query = q));

  const data = useLiveQuery(async () => {
    const [jobs, clients, running] = await Promise.all([
      db.jobs.toArray(),
      db.clients.toArray(),
      db.timeEntries.filter((e) => e.stop === null).toArray(),
    ]);
    return {
      jobs,
      clientNames: new Map(clients.map((c) => [c.id, c.name])),
      runningJobIds: new Set(running.map((r) => r.jobId)),
    };
  });

  const visible = useMemo(
    () => (data ? filterJobs(data.jobs, data.clientNames, filter, query, sort) : []),
    [data, filter, query, sort],
  );

  async function changeStatus(job: Job, status: JobStatus) {
    try {
      const prev = await setJobStatus(job.id, status);
      toast.show(`„${job.title}” → ${STATUS_LABELS[status]}`, {
        undo: prev ? () => restoreJobStatus(job.id, prev) : undefined,
      });
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się zmienić statusu.'));
    }
  }

  const filters: { value: Filter; label: string }[] = [
    { value: 'aktywne', label: 'Aktywne' },
    { value: 'wszystkie', label: 'Wszystkie' },
    ...JOB_STATUSES.map((s) => ({ value: s as Filter, label: STATUS_LABELS[s] })),
  ];

  return (
    <>
      <Header title="Zlecenia" />
      <Page>
        <RemindersBanner />
        <div className="relative mb-3">
          <label htmlFor="job-search" className="sr-only">
            Szukaj zleceń
          </label>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-slate-600" />
          <input
            id="job-search"
            type="search"
            className="input pl-10"
            placeholder="Szukaj: tytuł, klient, adres…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="-mx-3 mb-2 flex gap-2 overflow-x-auto px-3 pb-1" role="group" aria-label="Filtr statusu">
          {filters.map((f) => (
            <button
              key={f.value}
              className={`btn min-h-11 shrink-0 rounded-full border-2 px-4 text-sm ${
                filter === f.value ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-900'
              }`}
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="mb-3 flex items-center gap-2">
          <label htmlFor="job-sort" className="text-sm font-semibold text-slate-800">
            Sortuj:
          </label>
          <select id="job-sort" className="input min-h-11 w-auto flex-1 py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="zmiana">Ostatnio zmieniane</option>
            <option value="termin">Termin (najbliższe)</option>
            <option value="tytul">Tytuł A–Z</option>
            <option value="cena">Cena (najwyższa)</option>
          </select>
        </div>

        {!data ? (
          <Loading />
        ) : data.jobs.length === 0 ? (
          <EmptyState
            icon="briefcase"
            title="Brak zleceń"
            text="Dodaj pierwsze zlecenie przyciskiem +."
            action={
              <a className="btn-primary" href="#/zlecenia/nowe">
                Dodaj zlecenie
              </a>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon="search"
            title="Nic nie pasuje"
            text="Zmień filtr lub wyszukiwaną frazę."
            action={
              <button
                className="btn-secondary"
                onClick={() => {
                  setFilter('wszystkie');
                  setQuery('');
                }}
              >
                Pokaż wszystkie
              </button>
            }
          />
        ) : (
          <ul className="flex flex-col gap-3" aria-label={`Lista zleceń, ${visible.length}`}>
            {visible.map((job) => {
              const next = nextStatus(job.status);
              const running = data.runningJobIds.has(job.id);
              return (
                <li key={job.id} className="card p-0">
                  <a href={`#/zlecenia/${job.id}`} className="block rounded-t-2xl p-4 pb-2 active:bg-slate-50">
                    <div className="flex items-start gap-2">
                      <h2 className="flex-1 text-lg leading-tight font-bold">{job.title}</h2>
                      {running && (
                        <span className="flex items-center gap-1 rounded-full bg-green-700 px-2 py-0.5 text-xs font-bold text-white">
                          <Icon name="clock" className="h-4 w-4" /> Pracujesz
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-800">
                      {job.clientId ? data.clientNames.get(job.clientId) ?? 'Usunięty klient' : 'Bez klienta'}
                      {job.address && <> · {job.address}</>}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      {job.scheduledAt ? `Termin: ${formatDate(job.scheduledAt)}` : `Dodano: ${formatDate(job.createdAt)}`}
                      {job.price !== null && <> · {formatPLN(job.price)}</>}
                    </p>
                  </a>
                  <div className="flex items-center gap-2 px-4 pb-3">
                    <button
                      className="min-h-12 rounded-full"
                      aria-label={`Status: ${STATUS_LABELS[job.status]}. Zmień status`}
                      onClick={() => setSheetFor(job)}
                    >
                      <StatusChip status={job.status} />
                    </button>
                    {next && (
                      <button className="btn-secondary ml-auto min-h-12 px-3 text-sm" onClick={() => changeStatus(job, next)}>
                        <Icon name="arrowRight" className="h-5 w-5" />
                        {STATUS_LABELS[next]}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Page>
      <StatusSheet
        open={sheetFor !== null}
        current={sheetFor?.status ?? 'nowe'}
        onClose={() => setSheetFor(null)}
        onPick={(s) => {
          const job = sheetFor;
          setSheetFor(null);
          if (job && s !== job.status) void changeStatus(job, s);
        }}
      />
      <Fab href="#/zlecenia/nowe" label="Dodaj zlecenie" />
      <BottomNav path={path} />
    </>
  );
}
