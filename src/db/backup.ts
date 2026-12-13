/**
 * Kopia zapasowa JSON: eksport wszystkich danych (zdjęcia jako base64) i import z walidacją.
 * Import ZASTĘPUJE obecne dane (po potwierdzeniu w interfejsie).
 */
import { getDb } from './repo';
import {
  DEFAULT_SETTINGS,
  EXPENSE_CATEGORIES,
  JOB_STATUSES,
  PHOTO_TYPES,
  type Client,
  type Expense,
  type Job,
  type Photo,
  type Settings,
  type TimeEntry,
} from './types';

export const BACKUP_FORMAT = 'fachapp-backup';
export const BACKUP_VERSION = 1;

interface EncodedBlob {
  type: string;
  base64: string;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: {
    settings: Settings | null;
    clients: Client[];
    jobs: Job[];
    timeEntries: TimeEntry[];
    expenses: (Omit<Expense, 'receipt'> & { receipt: EncodedBlob | null })[];
    photos: (Omit<Photo, 'blob' | 'thumb'> & { blob: EncodedBlob; thumb: EncodedBlob })[];
  };
}

// --- base64 dla Blob (działa w przeglądarce i w Node) ---

async function encodeBlob(b: Blob): Promise<EncodedBlob> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return { type: b.type, base64: btoa(binary) };
}

function decodeBlob(e: EncodedBlob): Blob {
  const binary = atob(e.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: e.type });
}

export async function exportBackup(): Promise<BackupFile> {
  const db = getDb();
  const [settings, clients, jobs, timeEntries, expenses, photos] = await Promise.all([
    db.settings.get('main'),
    db.clients.toArray(),
    db.jobs.toArray(),
    db.timeEntries.toArray(),
    db.expenses.toArray(),
    db.photos.toArray(),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings: settings ?? null,
      clients,
      jobs,
      timeEntries,
      expenses: await Promise.all(
        expenses.map(async (e) => ({ ...e, receipt: e.receipt ? await encodeBlob(e.receipt) : null })),
      ),
      photos: await Promise.all(
        photos.map(async (p) => ({ ...p, blob: await encodeBlob(p.blob), thumb: await encodeBlob(p.thumb) })),
      ),
    },
  };
}

// --- walidacja importu ---

export class BackupError extends Error {
  name = 'BackupError';
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = (v: unknown) => v === null || isNum(v);
const isEncoded = (v: unknown): v is EncodedBlob => isObj(v) && isStr(v.type) && isStr(v.base64);

function checkArray(data: Record<string, unknown>, key: string, check: (x: Record<string, unknown>) => boolean) {
  const arr = data[key];
  if (!Array.isArray(arr)) throw new BackupError(`Brak sekcji „${key}” w pliku.`);
  arr.forEach((x, i) => {
    if (!isObj(x) || !isStr(x.id) || !check(x)) {
      throw new BackupError(`Uszkodzony wpis nr ${i + 1} w sekcji „${key}”.`);
    }
  });
}

/** Sprawdza strukturę pliku. Rzuca BackupError z czytelnym komunikatem. */
export function validateBackup(raw: unknown): BackupFile {
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT) throw new BackupError('To nie jest plik kopii FachApp.');
  if (!isNum(raw.version) || raw.version > BACKUP_VERSION) {
    throw new BackupError('Kopia pochodzi z nowszej wersji aplikacji. Zaktualizuj FachApp.');
  }
  const data = raw.data;
  if (!isObj(data)) throw new BackupError('Plik nie zawiera danych.');
  checkArray(data, 'clients', (x) => isStr(x.name));
  checkArray(
    data,
    'jobs',
    (x) => isStr(x.title) && JOB_STATUSES.includes(x.status as never) && isNumOrNull(x.price) && isNum(x.createdAt),
  );
  checkArray(data, 'timeEntries', (x) => isStr(x.jobId) && isNum(x.start) && isNumOrNull(x.stop));
  checkArray(
    data,
    'expenses',
    (x) =>
      isStr(x.jobId) &&
      isNum(x.amount) &&
      isNum(x.date) &&
      EXPENSE_CATEGORIES.includes(x.category as never) &&
      (x.receipt === null || isEncoded(x.receipt)),
  );
  checkArray(
    data,
    'photos',
    (x) => isStr(x.jobId) && PHOTO_TYPES.includes(x.type as never) && isEncoded(x.blob) && isEncoded(x.thumb),
  );
  if (data.settings !== null && !isObj(data.settings)) throw new BackupError('Uszkodzone ustawienia w pliku.');
  return raw as unknown as BackupFile;
}

export interface ImportSummary {
  clients: number;
  jobs: number;
  timeEntries: number;
  expenses: number;
  photos: number;
}

/** Zastępuje wszystkie dane zawartością kopii (w jednej transakcji: albo wszystko, albo nic). */
export async function importBackup(raw: unknown): Promise<ImportSummary> {
  const file = validateBackup(raw);
  const d = file.data;
  const expenses: Expense[] = d.expenses.map((e) => ({ ...e, receipt: e.receipt ? decodeBlob(e.receipt) : null }));
  const photos: Photo[] = d.photos.map((p) => ({ ...p, blob: decodeBlob(p.blob), thumb: decodeBlob(p.thumb) }));
  const db = getDb();
  await db.transaction('rw', [db.clients, db.jobs, db.timeEntries, db.expenses, db.photos, db.settings], async () => {
    await Promise.all([
      db.clients.clear(),
      db.jobs.clear(),
      db.timeEntries.clear(),
      db.expenses.clear(),
      db.photos.clear(),
      db.settings.clear(),
    ]);
    await db.clients.bulkAdd(d.clients);
    await db.jobs.bulkAdd(d.jobs);
    await db.timeEntries.bulkAdd(d.timeEntries);
    await db.expenses.bulkAdd(expenses);
    await db.photos.bulkAdd(photos);
    if (d.settings) await db.settings.put({ ...DEFAULT_SETTINGS, ...d.settings, id: 'main' });
  });
  return {
    clients: d.clients.length,
    jobs: d.jobs.length,
    timeEntries: d.timeEntries.length,
    expenses: expenses.length,
    photos: photos.length,
  };
}
