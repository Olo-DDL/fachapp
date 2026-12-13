/**
 * Operacje na danych. Ekrany korzystają tylko z tych funkcji (nie z db bezpośrednio przy zapisie),
 * dzięki czemu logika (znaczniki czasu, kaskadowe usuwanie, cofanie) jest w jednym miejscu.
 */
import { db as defaultDb, type FachDB } from './schema';
import {
  DEFAULT_SETTINGS,
  type Client,
  type Doc,
  type DocKind,
  type Expense,
  type Job,
  type JobStatus,
  type JobTemplate,
  type Photo,
  type PriceItem,
  type Protocol,
  type Settings,
  type TimeEntry,
  type VoiceNote,
} from './types';
import { newId } from '../lib/id';
import { applyStatus } from '../lib/status';
import { canDeleteSalesDoc, formatDocNumber, nextSeq, periodKey } from '../lib/numbering';

let db: FachDB = defaultDb;
/** Tylko do testów: podmiana instancji bazy. */
export function _setDb(instance: FachDB) {
  db = instance;
}
export function getDb(): FachDB {
  return db;
}

// ---------- Ustawienia ----------

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('main');
  return { ...DEFAULT_SETTINGS, ...s };
}

export async function saveSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, id: 'main' });
}

// ---------- Klienci ----------

export type ClientInput = Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;

export async function saveClient(input: ClientInput, id?: string): Promise<string> {
  const now = Date.now();
  if (id) {
    await db.clients.update(id, { ...input, updatedAt: now });
    return id;
  }
  const newClient: Client = { ...input, id: newId(), createdAt: now, updatedAt: now };
  await db.clients.add(newClient);
  return newClient.id;
}

/** Usuwa klienta. Zlecenia zostają, ale tracą powiązanie. Zwraca dane do cofnięcia. */
export async function deleteClient(id: string): Promise<{ client: Client; jobIds: string[] } | null> {
  return db.transaction('rw', db.clients, db.jobs, async () => {
    const client = await db.clients.get(id);
    if (!client) return null;
    const jobs = await db.jobs.where('clientId').equals(id).toArray();
    await db.jobs.bulkUpdate(jobs.map((j) => ({ key: j.id, changes: { clientId: null } })));
    await db.clients.delete(id);
    return { client, jobIds: jobs.map((j) => j.id) };
  });
}

export async function restoreClient(snap: { client: Client; jobIds: string[] }): Promise<void> {
  await db.transaction('rw', db.clients, db.jobs, async () => {
    await db.clients.put(snap.client);
    await db.jobs.bulkUpdate(snap.jobIds.map((id) => ({ key: id, changes: { clientId: snap.client.id } })));
  });
}

// ---------- Zlecenia ----------

export type JobInput = Omit<Job, 'id' | 'createdAt' | 'updatedAt' | 'completedAt' | 'status'> & { status: JobStatus };

export async function saveJob(input: JobInput, id?: string): Promise<string> {
  const now = Date.now();
  if (id) {
    const existing = await db.jobs.get(id);
    if (!existing) throw new Error('Nie znaleziono zlecenia');
    const statusChanges = existing.status !== input.status ? applyStatus(existing, input.status, now) : {};
    await db.jobs.update(id, { ...input, ...statusChanges, updatedAt: now });
    return id;
  }
  const job: Job = {
    ...input,
    id: newId(),
    createdAt: now,
    updatedAt: now,
    ...applyStatus({ status: input.status, completedAt: null }, input.status, now),
  };
  await db.jobs.add(job);
  return job.id;
}

/** Zmienia status. Zwraca poprzedni stan (do cofnięcia). */
export async function setJobStatus(id: string, status: JobStatus): Promise<Pick<Job, 'status' | 'completedAt'> | null> {
  const job = await db.jobs.get(id);
  if (!job) return null;
  const prev = { status: job.status, completedAt: job.completedAt };
  await db.jobs.update(id, { ...applyStatus(job, status), updatedAt: Date.now() });
  return prev;
}

export async function restoreJobStatus(id: string, prev: Pick<Job, 'status' | 'completedAt'>): Promise<void> {
  await db.jobs.update(id, { ...prev, updatedAt: Date.now() });
}

export interface JobSnapshot {
  job: Job;
  entries: TimeEntry[];
  expenses: Expense[];
  photos: Photo[];
  docs: Doc[];
  protocols: Protocol[];
  voiceNotes: VoiceNote[];
}

export class BlockedError extends Error {
  name = 'BlockedError';
}

const JOB_CHILD_TABLES = () => [db.jobs, db.timeEntries, db.expenses, db.photos, db.docs, db.protocols, db.voiceNotes];

/**
 * Usuwa zlecenie wraz z czasem pracy, kosztami, zdjęciami, wycenami, protokołami i notatkami.
 * Zlecenia z wystawioną fakturą / rachunkiem nie można usunąć (dokumenty księgowe muszą zostać).
 */
export async function deleteJob(id: string): Promise<JobSnapshot | null> {
  return db.transaction('rw', JOB_CHILD_TABLES(), async () => {
    const job = await db.jobs.get(id);
    if (!job) return null;
    const docs = await db.docs.where('jobId').equals(id).toArray();
    if (docs.some((d) => d.kind !== 'wycena')) {
      throw new BlockedError('To zlecenie ma wystawioną fakturę lub rachunek, więc nie można go usunąć. Możesz zmienić jego status na „Anulowane”.');
    }
    const [entries, expenses, photos, protocols, voiceNotes] = await Promise.all([
      db.timeEntries.where('jobId').equals(id).toArray(),
      db.expenses.where('jobId').equals(id).toArray(),
      db.photos.where('jobId').equals(id).toArray(),
      db.protocols.where('jobId').equals(id).toArray(),
      db.voiceNotes.where('jobId').equals(id).toArray(),
    ]);
    await Promise.all([
      db.timeEntries.where('jobId').equals(id).delete(),
      db.expenses.where('jobId').equals(id).delete(),
      db.photos.where('jobId').equals(id).delete(),
      db.docs.where('jobId').equals(id).delete(),
      db.protocols.where('jobId').equals(id).delete(),
      db.voiceNotes.where('jobId').equals(id).delete(),
      db.jobs.delete(id),
    ]);
    return { job, entries, expenses, photos, docs, protocols, voiceNotes };
  });
}

export async function restoreJob(snap: JobSnapshot): Promise<void> {
  await db.transaction('rw', JOB_CHILD_TABLES(), async () => {
    await db.jobs.put(snap.job);
    await db.timeEntries.bulkPut(snap.entries);
    await db.expenses.bulkPut(snap.expenses);
    await db.photos.bulkPut(snap.photos);
    await db.docs.bulkPut(snap.docs);
    await db.protocols.bulkPut(snap.protocols);
    await db.voiceNotes.bulkPut(snap.voiceNotes);
  });
}

// ---------- Timer / czas pracy ----------

/**
 * Uruchamia timer dla zlecenia. Wcześniej zatrzymuje każdą inną uruchomioną sesję
 * (fachowiec pracuje w jednym miejscu naraz). Zwraca listę zleceń, których timer zatrzymano.
 */
export async function startTimer(jobId: string, now: number = Date.now()): Promise<string[]> {
  return db.transaction('rw', db.timeEntries, db.jobs, async () => {
    const running = await db.timeEntries.filter((e) => e.stop === null).toArray();
    const stoppedOther: string[] = [];
    for (const r of running) {
      if (r.jobId === jobId) return []; // już działa
      await db.timeEntries.update(r.id, { stop: now });
      stoppedOther.push(r.jobId);
    }
    await db.timeEntries.add({ id: newId(), jobId, start: now, stop: null, note: '' });
    // Start pracy przy nowym zleceniu lub wycenie → automatycznie „w trakcie”.
    const job = await db.jobs.get(jobId);
    if (job && (job.status === 'nowe' || job.status === 'wycena')) {
      await db.jobs.update(jobId, { status: 'w_trakcie', updatedAt: now });
    }
    return stoppedOther;
  });
}

/** Zatrzymuje (pauzuje) uruchomioną sesję zlecenia. */
export async function stopTimer(jobId: string, now: number = Date.now()): Promise<void> {
  const running = await db.timeEntries
    .where('jobId')
    .equals(jobId)
    .filter((e) => e.stop === null)
    .toArray();
  await Promise.all(running.map((r) => db.timeEntries.update(r.id, { stop: Math.max(now, r.start) })));
}

export async function saveTimeEntry(entry: Omit<TimeEntry, 'id'>, id?: string): Promise<string> {
  if (id) {
    await db.timeEntries.update(id, entry);
    return id;
  }
  const newEntry: TimeEntry = { ...entry, id: newId() };
  await db.timeEntries.add(newEntry);
  return newEntry.id;
}

export async function deleteTimeEntry(id: string): Promise<TimeEntry | undefined> {
  const e = await db.timeEntries.get(id);
  await db.timeEntries.delete(id);
  return e;
}

export async function restoreTimeEntry(e: TimeEntry): Promise<void> {
  await db.timeEntries.put(e);
}

// ---------- Koszty ----------

export async function saveExpense(input: Omit<Expense, 'id'>, id?: string): Promise<string> {
  if (id) {
    await db.expenses.update(id, input);
    return id;
  }
  const ex: Expense = { ...input, id: newId() };
  await db.expenses.add(ex);
  return ex.id;
}

export async function deleteExpense(id: string): Promise<Expense | undefined> {
  const e = await db.expenses.get(id);
  await db.expenses.delete(id);
  return e;
}

export async function restoreExpense(e: Expense): Promise<void> {
  await db.expenses.put(e);
}

// ---------- Zdjęcia ----------

export async function addPhoto(jobId: string, type: Photo['type'], blob: Blob, thumb: Blob): Promise<string> {
  const p: Photo = { id: newId(), jobId, type, blob, thumb, createdAt: Date.now() };
  await db.photos.add(p);
  return p.id;
}

export async function deletePhoto(id: string): Promise<Photo | undefined> {
  const p = await db.photos.get(id);
  await db.photos.delete(id);
  return p;
}

export async function restorePhoto(p: Photo): Promise<void> {
  await db.photos.put(p);
}

// ---------- Cennik i szablony ----------

export async function savePriceItem(input: Omit<PriceItem, 'id' | 'createdAt'>, id?: string): Promise<string> {
  if (id) {
    await db.priceItems.update(id, input);
    return id;
  }
  const item: PriceItem = { ...input, id: newId(), createdAt: Date.now() };
  await db.priceItems.add(item);
  return item.id;
}

export async function deletePriceItem(id: string): Promise<PriceItem | undefined> {
  const it = await db.priceItems.get(id);
  await db.priceItems.delete(id);
  return it;
}

export async function restorePriceItem(it: PriceItem): Promise<void> {
  await db.priceItems.put(it);
}

export async function saveTemplate(input: Omit<JobTemplate, 'id' | 'createdAt'>, id?: string): Promise<string> {
  if (id) {
    await db.templates.update(id, input);
    return id;
  }
  const t: JobTemplate = { ...input, id: newId(), createdAt: Date.now() };
  await db.templates.add(t);
  return t.id;
}

export async function deleteTemplate(id: string): Promise<JobTemplate | undefined> {
  const t = await db.templates.get(id);
  await db.templates.delete(id);
  return t;
}

export async function restoreTemplate(t: JobTemplate): Promise<void> {
  await db.templates.put(t);
}

// ---------- Dokumenty: wyceny, faktury, rachunki ----------

/** Seria numeracji: faktury i rachunki wspólna („sprzedaż”), wyceny osobno. */
function seriesKinds(kind: DocKind): DocKind[] {
  return kind === 'wycena' ? ['wycena'] : ['faktura', 'rachunek'];
}

export type DocInput = Omit<Doc, 'id' | 'number' | 'seq' | 'period' | 'createdAt' | 'updatedAt'>;

/** Tworzy dokument i nadaje mu kolejny numer (w jednej transakcji – bez duplikatów). */
export async function createDoc(input: DocInput): Promise<Doc> {
  const settings = await getSettings();
  return db.transaction('rw', db.docs, async () => {
    const reset = input.kind === 'wycena' ? 'rok' : settings.numberReset;
    const period = periodKey(input.issueDate, reset);
    const existing = await db.docs
      .where('kind')
      .anyOf(seriesKinds(input.kind))
      .filter((d) => d.period === period)
      .toArray();
    const seq = nextSeq(existing.map((d) => d.seq));
    const format = input.kind === 'wycena' ? settings.quoteNumberFormat : settings.numberFormat;
    const now = Date.now();
    const doc: Doc = { ...input, id: newId(), seq, period, number: formatDocNumber(format, seq, input.issueDate), createdAt: now, updatedAt: now };
    await db.docs.add(doc);
    return doc;
  });
}

/** Aktualizuje treść dokumentu (numer, okres i rodzaj pozostają bez zmian). */
export async function updateDoc(id: string, patch: Partial<Omit<Doc, 'id' | 'number' | 'seq' | 'period' | 'kind' | 'createdAt'>>): Promise<void> {
  await db.docs.update(id, { ...patch, updatedAt: Date.now() });
}

/** Sprawdza, czy dokument można usunąć: wyceny zawsze, faktury / rachunki tylko ostatnie w okresie. */
export async function docDeletable(doc: Doc): Promise<boolean> {
  if (doc.kind === 'wycena') return true;
  const series = await db.docs.where('kind').anyOf(seriesKinds(doc.kind)).toArray();
  return canDeleteSalesDoc(doc, series);
}

export async function deleteDoc(id: string): Promise<Doc | undefined> {
  return db.transaction('rw', db.docs, async () => {
    const d = await db.docs.get(id);
    if (!d) return undefined;
    if (!(await docDeletable(d))) {
      throw new BlockedError('Można usunąć tylko ostatnią fakturę lub rachunek w danym okresie, żeby nie było luk w numeracji.');
    }
    await db.docs.delete(id);
    return d;
  });
}

export async function restoreDoc(d: Doc): Promise<void> {
  await db.docs.put(d);
}

// ---------- Protokoły i notatki głosowe ----------

export async function saveProtocol(input: Omit<Protocol, 'id' | 'createdAt'>): Promise<string> {
  const p: Protocol = { ...input, id: newId(), createdAt: Date.now() };
  await db.protocols.add(p);
  return p.id;
}

export async function deleteProtocol(id: string): Promise<Protocol | undefined> {
  const p = await db.protocols.get(id);
  await db.protocols.delete(id);
  return p;
}

export async function restoreProtocol(p: Protocol): Promise<void> {
  await db.protocols.put(p);
}

export async function addVoiceNote(jobId: string, blob: Blob, durationMs: number): Promise<string> {
  const v: VoiceNote = { id: newId(), jobId, blob, durationMs, createdAt: Date.now() };
  await db.voiceNotes.add(v);
  return v.id;
}

export async function deleteVoiceNote(id: string): Promise<VoiceNote | undefined> {
  const v = await db.voiceNotes.get(id);
  await db.voiceNotes.delete(id);
  return v;
}

export async function restoreVoiceNote(v: VoiceNote): Promise<void> {
  await db.voiceNotes.put(v);
}

// ---------- Wszystkie dane ----------

export const ALL_TABLES = () => [
  db.clients,
  db.jobs,
  db.timeEntries,
  db.expenses,
  db.photos,
  db.settings,
  db.priceItems,
  db.templates,
  db.docs,
  db.protocols,
  db.voiceNotes,
];

/** Usuwa wszystkie dane (RODO: prawo do usunięcia). */
export async function wipeAll(): Promise<void> {
  await db.transaction('rw', ALL_TABLES(), async () => {
    await Promise.all(ALL_TABLES().map((t) => t.clear()));
  });
}
