/**
 * Operacje na danych. Ekrany korzystają tylko z tych funkcji (nie z db bezpośrednio przy zapisie),
 * dzięki czemu logika (znaczniki czasu, kaskadowe usuwanie, cofanie) jest w jednym miejscu.
 */
import { db as defaultDb, type FachDB } from './schema';
import {
  DEFAULT_SETTINGS,
  type Client,
  type Expense,
  type Job,
  type JobStatus,
  type Photo,
  type Settings,
  type TimeEntry,
} from './types';
import { newId } from '../lib/id';
import { applyStatus } from '../lib/status';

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
}

/** Usuwa zlecenie wraz z czasem pracy, kosztami i zdjęciami. Zwraca kopię do cofnięcia. */
export async function deleteJob(id: string): Promise<JobSnapshot | null> {
  return db.transaction('rw', [db.jobs, db.timeEntries, db.expenses, db.photos], async () => {
    const job = await db.jobs.get(id);
    if (!job) return null;
    const [entries, expenses, photos] = await Promise.all([
      db.timeEntries.where('jobId').equals(id).toArray(),
      db.expenses.where('jobId').equals(id).toArray(),
      db.photos.where('jobId').equals(id).toArray(),
    ]);
    await Promise.all([
      db.timeEntries.where('jobId').equals(id).delete(),
      db.expenses.where('jobId').equals(id).delete(),
      db.photos.where('jobId').equals(id).delete(),
      db.jobs.delete(id),
    ]);
    return { job, entries, expenses, photos };
  });
}

export async function restoreJob(snap: JobSnapshot): Promise<void> {
  await db.transaction('rw', [db.jobs, db.timeEntries, db.expenses, db.photos], async () => {
    await db.jobs.put(snap.job);
    await db.timeEntries.bulkPut(snap.entries);
    await db.expenses.bulkPut(snap.expenses);
    await db.photos.bulkPut(snap.photos);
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

// ---------- Wszystkie dane ----------

/** Usuwa wszystkie dane (RODO: prawo do usunięcia). */
export async function wipeAll(): Promise<void> {
  await db.transaction('rw', [db.clients, db.jobs, db.timeEntries, db.expenses, db.photos, db.settings], async () => {
    await Promise.all([
      db.clients.clear(),
      db.jobs.clear(),
      db.timeEntries.clear(),
      db.expenses.clear(),
      db.photos.clear(),
      db.settings.clear(),
    ]);
  });
}
