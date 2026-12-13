/**
 * Model danych FachApp.
 * Kwoty pieniężne trzymamy jako liczby całkowite w groszach (unikamy błędów zaokrągleń float).
 * Daty trzymamy jako znacznik czasu w milisekundach (Date.now()).
 */

export type JobStatus = 'nowe' | 'wycena' | 'w_trakcie' | 'zakonczone' | 'rozliczone' | 'anulowane';

export const JOB_STATUSES: JobStatus[] = ['nowe', 'wycena', 'w_trakcie', 'zakonczone', 'rozliczone', 'anulowane'];

export const STATUS_LABELS: Record<JobStatus, string> = {
  nowe: 'Nowe',
  wycena: 'Wycena',
  w_trakcie: 'W trakcie',
  zakonczone: 'Zakończone',
  rozliczone: 'Rozliczone',
  anulowane: 'Anulowane',
};

export interface Client {
  id: string;
  name: string; // imię i nazwisko lub nazwa firmy
  phone: string;
  email: string;
  address: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface Job {
  id: string;
  clientId: string | null;
  title: string;
  description: string;
  address: string;
  lat: number | null;
  lng: number | null;
  status: JobStatus;
  createdAt: number;
  updatedAt: number;
  /** Planowany termin rozpoczęcia (opcjonalny). */
  scheduledAt: number | null;
  /** Moment pierwszego przejścia na „zakończone” lub „rozliczone” – data przychodu w statystykach. */
  completedAt: number | null;
  /** Cena netto w groszach; null = licz z godzin × stawka. */
  price: number | null;
  estimatedHours: number | null;
}

export interface TimeEntry {
  id: string;
  jobId: string;
  start: number;
  /** null = sesja trwa (timer uruchomiony). */
  stop: number | null;
  note: string;
}

export type ExpenseCategory = 'materialy' | 'narzedzia' | 'transport' | 'uslugi' | 'inne';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['materialy', 'narzedzia', 'transport', 'uslugi', 'inne'];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  materialy: 'Materiały',
  narzedzia: 'Narzędzia',
  transport: 'Transport',
  uslugi: 'Usługi obce',
  inne: 'Inne',
};

export interface Expense {
  id: string;
  jobId: string;
  name: string;
  /** Kwota netto w groszach. */
  amount: number;
  category: ExpenseCategory;
  /** Data poniesienia kosztu (domyślnie data dodania). */
  date: number;
  receipt: Blob | null;
}

export type PhotoType = 'przed' | 'w_trakcie' | 'po';

export const PHOTO_TYPES: PhotoType[] = ['przed', 'w_trakcie', 'po'];

export const PHOTO_TYPE_LABELS: Record<PhotoType, string> = {
  przed: 'Przed',
  w_trakcie: 'W trakcie',
  po: 'Po',
};

export interface Photo {
  id: string;
  jobId: string;
  type: PhotoType;
  blob: Blob;
  thumb: Blob;
  createdAt: number;
}

export interface Settings {
  id: 'main';
  companyName: string;
  ownerName: string;
  nip: string;
  phone: string;
  email: string;
  address: string;
  /** Stawka godzinowa netto w groszach. */
  hourlyRate: number;
  /** Domyślna stawka VAT w procentach (np. 23, 8). Używana od Etapu 2 (wyceny/faktury). */
  defaultVat: number;
  /** Format numeracji dokumentów, np. "FV/{NR}/{MM}/{RRRR}". Używany od Etapu 2. */
  numberFormat: string;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  companyName: '',
  ownerName: '',
  nip: '',
  phone: '',
  email: '',
  address: '',
  hourlyRate: 10000,
  defaultVat: 8,
  numberFormat: 'FV/{NR}/{MM}/{RRRR}',
};
