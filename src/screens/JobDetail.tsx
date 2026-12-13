/** Szczegóły zlecenia: dane, klient (zadzwoń / nawiguj), podsumowanie finansowe i zakładki Czas / Koszty / Zdjęcia. */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { STATUS_LABELS, type JobStatus } from '../db/types';
import { deleteJob, getSettings, restoreJob, restoreJobStatus, setJobStatus } from '../db/repo';
import { Header, Loading, NotFound, Page } from '../components/Layout';
import { StatusChip, StatusSheet } from '../components/Status';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { navigate } from '../hooks/useRoute';
import { useNow } from '../hooks/useNow';
import { jobRevenue, profit, profitPerHour, sum } from '../lib/money';
import { formatDateTime, formatPLN } from '../lib/format';
import { formatDuration, runningEntry, totalDuration } from '../lib/time';
import { navLink, telLink } from '../lib/links';
import { humanError } from '../lib/errors';
import { TimerPanel } from './TimerPanel';
import { ExpensesPanel } from './ExpensesPanel';
import { PhotosPanel } from './PhotosPanel';
import { DocsPanel } from './DocsPanel';
import { VoicePanel } from './VoicePanel';
import { googleCalendarLink, jobToIcs } from '../lib/calendar';
import { safeFilename, shareOrDownload } from '../lib/share';

type Tab = 'czas' | 'koszty' | 'zdjecia' | 'dokumenty' | 'notatki';
let lastTab: Tab = 'czas';

export function JobDetail({ id }: { id: string }) {
  const toast = useToast();
  const [tab, setTabState] = useState<Tab>(lastTab);
  const setTab = (t: Tab) => setTabState((lastTab = t));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  const data = useLiveQuery(async () => {
    const job = await db.jobs.get(id);
    if (!job) return null;
    const [client, entries, expenses, photos, settings, docs, protocols, voiceNotes] = await Promise.all([
      job.clientId ? db.clients.get(job.clientId) : Promise.resolve(undefined),
      db.timeEntries.where('jobId').equals(id).toArray(),
      db.expenses.where('jobId').equals(id).toArray(),
      db.photos.where('jobId').equals(id).toArray(),
      getSettings(),
      db.docs.where('jobId').equals(id).toArray(),
      db.protocols.where('jobId').equals(id).toArray(),
      db.voiceNotes.where('jobId').equals(id).toArray(),
    ]);
    return { job, client, entries, expenses, photos, settings, docs, protocols, voiceNotes };
  }, [id]);

  const now = useNow(!!data && !!runningEntry(data.entries), 30_000);

  if (data === undefined) return <Loading />;
  if (data === null) return <NotFound what="Zlecenie" back="/zlecenia" />;

  const { job, client, entries, expenses, photos, settings, docs, protocols, voiceNotes } = data;
  const worked = totalDuration(entries, now);
  const costs = sum(expenses.map((e) => e.amount));
  const revenue = jobRevenue(job, worked, settings.hourlyRate);
  const p = profit(revenue, costs);
  const pph = profitPerHour(p, worked);
  const nav = navLink({ address: job.address || client?.address, lat: job.lat, lng: job.lng });

  async function changeStatus(s: JobStatus) {
    try {
      const prev = await setJobStatus(job.id, s);
      toast.show(`Status: ${STATUS_LABELS[s]}`, { undo: prev ? () => restoreJobStatus(job.id, prev) : undefined });
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się zmienić statusu.'));
    }
  }

  async function doDelete() {
    setConfirmDelete(false);
    try {
      const snap = await deleteJob(job.id);
      navigate('/zlecenia', true);
      toast.show('Usunięto zlecenie.', { undo: snap ? () => restoreJob(snap) : undefined });
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się usunąć zlecenia.'));
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'czas', label: `Czas` },
    { id: 'koszty', label: `Koszty (${expenses.length})` },
    { id: 'zdjecia', label: `Zdjęcia (${photos.length})` },
    { id: 'dokumenty', label: `Dokumenty (${docs.length + protocols.length})` },
    { id: 'notatki', label: `Notatki (${voiceNotes.length})` },
  ];

  const gcal = googleCalendarLink({ ...job, address: job.address || client?.address || '' });
  async function shareIcs() {
    const ics = jobToIcs({ ...job, address: job.address || client?.address || '' });
    if (!ics) return;
    try {
      await shareOrDownload(new Blob([ics], { type: 'text/calendar' }), `${safeFilename(job.title)}.ics`, job.title);
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  return (
    <>
      <Header
        title={job.title}
        back="/zlecenia"
        actions={
          <>
            <a href={`#/zlecenia/${job.id}/edycja`} className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Edytuj zlecenie">
              <Icon name="edit" />
            </a>
            <button className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Usuń zlecenie" onClick={() => setConfirmDelete(true)}>
              <Icon name="trash" />
            </button>
          </>
        }
      />
      <Page>
        <div className="card mb-3">
          <div className="mb-2 flex items-center gap-2">
            <button className="min-h-12" onClick={() => setStatusOpen(true)} aria-label={`Status: ${STATUS_LABELS[job.status]}. Zmień status`}>
              <StatusChip status={job.status} />
            </button>
            {job.scheduledAt && <span className="text-sm text-slate-700">Termin: {formatDateTime(job.scheduledAt)}</span>}
          </div>
          {gcal && (
            <div className="mb-2 flex flex-wrap gap-x-4">
              <a href={gcal} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-1 font-semibold text-brand-700 underline">
                <Icon name="calendar" className="h-5 w-5" /> Dodaj do Kalendarza Google
              </a>
              <button className="inline-flex min-h-12 items-center font-semibold text-brand-700 underline" onClick={shareIcs}>
                Plik .ics
              </button>
            </div>
          )}
          {client ? (
            <a href={`#/klienci/${client.id}/edycja`} className="text-lg font-semibold underline">
              {client.name}
            </a>
          ) : (
            <p className="text-slate-700">Bez klienta</p>
          )}
          {(job.address || client?.address) && <p className="mt-1">{job.address || client?.address}</p>}
          {job.description && <p className="mt-2 whitespace-pre-wrap text-slate-800">{job.description}</p>}

          <div className="mt-3 flex gap-3">
            {client?.phone ? (
              <a href={telLink(client.phone)} className="btn-primary flex-1">
                <Icon name="phone" /> Zadzwoń
              </a>
            ) : (
              <span className="btn-secondary flex-1 opacity-60" aria-disabled="true">
                <Icon name="phone" /> Brak telefonu
              </span>
            )}
            {nav ? (
              <a href={nav} target="_blank" rel="noopener noreferrer" className="btn-secondary flex-1">
                <Icon name="nav" /> Nawiguj
              </a>
            ) : (
              <span className="btn-secondary flex-1 opacity-60" aria-disabled="true">
                <Icon name="nav" /> Brak adresu
              </span>
            )}
          </div>
        </div>

        <dl className="card mb-3 grid grid-cols-2 gap-3">
          <div>
            <dt className="text-sm text-slate-700">Przychód {job.price === null && '(z godzin)'}</dt>
            <dd className="text-lg font-bold">{formatPLN(revenue)}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-700">Koszty</dt>
            <dd className="text-lg font-bold">{formatPLN(costs)}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-700">Zysk</dt>
            <dd className={`text-lg font-bold ${p < 0 ? 'text-red-700' : 'text-green-800'}`}>{formatPLN(p)}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-700">Zysk / h ({formatDuration(worked)})</dt>
            <dd className="text-lg font-bold">{pph === null ? '—' : formatPLN(pph)}</dd>
          </div>
        </dl>

        <div className="-mx-3 mb-3 flex gap-1 overflow-x-auto bg-slate-200 p-1 sm:mx-0 sm:rounded-xl" role="tablist" aria-label="Sekcje zlecenia">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              className={`min-h-12 shrink-0 rounded-lg px-3 text-sm font-bold whitespace-nowrap ${tab === t.id ? 'bg-white text-brand-700 shadow' : 'text-slate-800'}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'czas' && <TimerPanel job={job} entries={entries} />}
          {tab === 'koszty' && <ExpensesPanel jobId={job.id} expenses={expenses} />}
          {tab === 'zdjecia' && <PhotosPanel jobId={job.id} photos={photos} />}
          {tab === 'dokumenty' && <DocsPanel jobId={job.id} docs={docs} protocols={protocols} settings={settings} />}
          {tab === 'notatki' && <VoicePanel jobId={job.id} notes={voiceNotes} />}
        </div>
      </Page>

      <StatusSheet
        open={statusOpen}
        current={job.status}
        onClose={() => setStatusOpen(false)}
        onPick={(s) => {
          setStatusOpen(false);
          if (s !== job.status) void changeStatus(s);
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Usunąć zlecenie?"
        message={
          <>
            Zostaną usunięte także: czas pracy ({entries.length}), koszty ({expenses.length}), zdjęcia ({photos.length}), wyceny, protokoły i notatki głosowe. Przez chwilę możesz to cofnąć.
          </>
        }
        confirmLabel="Usuń"
        danger
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
