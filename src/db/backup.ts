/**
 * Kopia zapasowa JSON: eksport wszystkich danych (pliki binarne – zdjęcia, logo, podpisy, nagrania – jako base64)
 * i import z walidacją. Import ZASTĘPUJE obecne dane (po potwierdzeniu w interfejsie).
 * Wersja 2 (Etap 2) dodaje: cennik, szablony, dokumenty, protokoły, notatki głosowe. Kopie v1 nadal się wczytują.
 */
import { ALL_TABLES, getDb } from './repo';
import {
  DEFAULT_SETTINGS,
  EXPENSE_CATEGORIES,
  JOB_STATUSES,
  PHOTO_TYPES,
  type Client,
  type Doc,
  type Expense,
  type Job,
  type JobTemplate,
  type Photo,
  type PriceItem,
  type Protocol,
  type Settings,
  type TimeEntry,
  type VoiceNote,
} from './types';

export const BACKUP_FORMAT = 'fachapp-backup';
export const BACKUP_VERSION = 2;

interface EncodedBlob {
  type: string;
  base64: string;
}

type Enc<T, K extends keyof T> = Omit<T, K> & { [P in K]: null extends T[P] ? EncodedBlob | null : EncodedBlob };

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: {
    settings: Enc<Settings, 'logo'> | null;
    clients: Client[];
    jobs: Job[];
    timeEntries: TimeEntry[];
    expenses: Enc<Expense, 'receipt'>[];
    photos: Enc<Photo, 'blob' | 'thumb'>[];
    priceItems: PriceItem[];
    templates: JobTemplate[];
    docs: Doc[];
    protocols: Enc<Protocol, 'signature'>[];
    voiceNotes: Enc<VoiceNote, 'blob'>[];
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

const encOpt = async (b: Blob | null | undefined) => (b ? encodeBlob(b) : null);

export async function exportBackup(): Promise<BackupFile> {
  const db = getDb();
  const [settings, clients, jobs, timeEntries, expenses, photos, priceItems, templates, docs, protocols, voiceNotes] = await Promise.all([
    db.settings.get('main'),
    db.clients.toArray(),
    db.jobs.toArray(),
    db.timeEntries.toArray(),
    db.expenses.toArray(),
    db.photos.toArray(),
    db.priceItems.toArray(),
    db.templates.toArray(),
    db.docs.toArray(),
    db.protocols.toArray(),
    db.voiceNotes.toArray(),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings: settings ? { ...settings, logo: await encOpt(settings.logo) } : null,
      clients,
      jobs,
      timeEntries,
      expenses: await Promise.all(expenses.map(async (e) => ({ ...e, receipt: await encOpt(e.receipt) }))),
      photos: await Promise.all(photos.map(async (p) => ({ ...p, blob: await encodeBlob(p.blob), thumb: await encodeBlob(p.thumb) }))),
      priceItems,
      templates,
      docs,
      protocols: await Promise.all(protocols.map(async (p) => ({ ...p, signature: await encodeBlob(p.signature) }))),
      voiceNotes: await Promise.all(voiceNotes.map(async (v) => ({ ...v, blob: await encodeBlob(v.blob) }))),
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
const isItems = (v: unknown) => Array.isArray(v) && v.every((i) => isObj(i) && isStr(i.name) && isNum(i.qty) && isNum(i.unitPrice));

const SECTION_NAMES: Record<string, string> = {
  clients: 'klienci',
  jobs: 'zlecenia',
  timeEntries: 'czas pracy',
  expenses: 'koszty',
  photos: 'zdjęcia',
  priceItems: 'cennik',
  templates: 'szablony',
  docs: 'dokumenty',
  protocols: 'protokoły',
  voiceNotes: 'notatki głosowe',
};

function checkArray(data: Record<string, unknown>, key: string, check: (x: Record<string, unknown>) => boolean, optional = false) {
  if (optional && data[key] === undefined) {
    data[key] = []; // kopia ze starszej wersji
    return;
  }
  const arr = data[key];
  if (!Array.isArray(arr)) throw new BackupError(`Brak sekcji „${SECTION_NAMES[key]}” w pliku.`);
  arr.forEach((x, i) => {
    if (!isObj(x) || !isStr(x.id) || !check(x)) {
      throw new BackupError(`Uszkodzony wpis nr ${i + 1} w sekcji „${SECTION_NAMES[key]}”.`);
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
  checkArray(data, 'jobs', (x) => isStr(x.title) && JOB_STATUSES.includes(x.status as never) && isNumOrNull(x.price) && isNum(x.createdAt));
  checkArray(data, 'timeEntries', (x) => isStr(x.jobId) && isNum(x.start) && isNumOrNull(x.stop));
  checkArray(
    data,
    'expenses',
    (x) => isStr(x.jobId) && isNum(x.amount) && isNum(x.date) && EXPENSE_CATEGORIES.includes(x.category as never) && (x.receipt === null || isEncoded(x.receipt)),
  );
  checkArray(data, 'photos', (x) => isStr(x.jobId) && PHOTO_TYPES.includes(x.type as never) && isEncoded(x.blob) && isEncoded(x.thumb));
  checkArray(data, 'priceItems', (x) => isStr(x.name) && isNum(x.price), true);
  checkArray(data, 'templates', (x) => isStr(x.name) && isItems(x.items), true);
  checkArray(data, 'docs', (x) => isStr(x.jobId) && ['wycena', 'faktura', 'rachunek'].includes(x.kind as string) && isStr(x.number) && isNum(x.seq) && isItems(x.items), true);
  checkArray(data, 'protocols', (x) => isStr(x.jobId) && isEncoded(x.signature), true);
  checkArray(data, 'voiceNotes', (x) => isStr(x.jobId) && isEncoded(x.blob), true);
  if (data.settings !== null && !isObj(data.settings)) throw new BackupError('Uszkodzone ustawienia w pliku.');
  if (isObj(data.settings) && data.settings.logo != null && !isEncoded(data.settings.logo)) throw new BackupError('Uszkodzone logo w ustawieniach.');
  return raw as unknown as BackupFile;
}

export interface ImportSummary {
  clients: number;
  jobs: number;
  docs: number;
  photos: number;
}

/** Zastępuje wszystkie dane zawartością kopii (w jednej transakcji: albo wszystko, albo nic). */
export async function importBackup(raw: unknown): Promise<ImportSummary> {
  const file = validateBackup(raw);
  const d = file.data;
  const expenses: Expense[] = d.expenses.map((e) => ({ ...e, receipt: e.receipt ? decodeBlob(e.receipt) : null }));
  const photos: Photo[] = d.photos.map((p) => ({ ...p, blob: decodeBlob(p.blob), thumb: decodeBlob(p.thumb) }));
  const protocols: Protocol[] = d.protocols.map((p) => ({ ...p, signature: decodeBlob(p.signature) }));
  const voiceNotes: VoiceNote[] = d.voiceNotes.map((v) => ({ ...v, blob: decodeBlob(v.blob) }));
  const settings: Settings | null = d.settings ? { ...DEFAULT_SETTINGS, ...d.settings, logo: d.settings.logo ? decodeBlob(d.settings.logo) : null, id: 'main' } : null;
  const db = getDb();
  await db.transaction('rw', ALL_TABLES(), async () => {
    await Promise.all(ALL_TABLES().map((t) => t.clear()));
    await db.clients.bulkAdd(d.clients);
    await db.jobs.bulkAdd(d.jobs);
    await db.timeEntries.bulkAdd(d.timeEntries);
    await db.expenses.bulkAdd(expenses);
    await db.photos.bulkAdd(photos);
    await db.priceItems.bulkAdd(d.priceItems);
    await db.templates.bulkAdd(d.templates);
    await db.docs.bulkAdd(d.docs);
    await db.protocols.bulkAdd(protocols);
    await db.voiceNotes.bulkAdd(voiceNotes);
    if (settings) await db.settings.put(settings);
  });
  return { clients: d.clients.length, jobs: d.jobs.length, docs: d.docs.length, photos: photos.length };
}
