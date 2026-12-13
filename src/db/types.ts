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
  /** NIP nabywcy (opcjonalny, dla firm – na fakturze). Od v2. */
  nip?: string;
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
  /** Planowane pozycje (np. z szablonu) – trafiają do nowej wyceny. Od v2. */
  items?: DocItem[];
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
  /** Czy firma jest czynnym podatnikiem VAT (faktura VAT) – inaczej rachunek bez VAT (zwolnienie). */
  vatPayer: boolean;
  /** Podstawa zwolnienia z VAT drukowana na rachunku. */
  vatExemptionNote: string;
  bankAccount: string;
  /** Logo firmy (PNG/JPEG) do dokumentów PDF. */
  logo: Blob | null;
  /** Domyślny termin płatności w dniach. */
  paymentDays: number;
  /** Format numeracji wycen, np. "WYC/{NR}/{RRRR}". */
  quoteNumberFormat: string;
  /** Okres zerowania numeracji faktur: co miesiąc lub co rok. */
  numberReset: 'miesiac' | 'rok';
  theme: 'system' | 'jasny' | 'ciemny';
  highContrast: boolean;
  /** Przypomnienia w aplikacji o zleceniach na dziś/jutro. */
  reminders: boolean;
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
  vatPayer: true,
  vatExemptionNote: 'Zwolnienie podmiotowe z VAT – art. 113 ust. 1 ustawy o VAT',
  bankAccount: '',
  logo: null,
  paymentDays: 7,
  quoteNumberFormat: 'WYC/{NR}/{RRRR}',
  numberReset: 'miesiac',
  theme: 'system',
  highContrast: false,
  reminders: true,
};

// ---------------- Etap 2 ----------------

/** Stawka VAT: liczba w procentach lub „zw” (zwolnione). */
export type VatRate = number | 'zw';

export const VAT_RATES: VatRate[] = [23, 8, 5, 0, 'zw'];

export const UNITS = ['usł.', 'szt.', 'h', 'm²', 'mb', 'm³', 'kpl.', 'kg', 'l'] as const;

/** Pozycja cennika usług / materiałów. */
export interface PriceItem {
  id: string;
  name: string;
  unit: string;
  /** Cena jednostkowa netto w groszach. */
  price: number;
  vat: VatRate;
  createdAt: number;
}

/** Pozycja dokumentu (wyceny, faktury). */
export interface DocItem {
  name: string;
  qty: number;
  unit: string;
  /** Cena jednostkowa netto w groszach. */
  unitPrice: number;
  vat: VatRate;
}

/** Szablon zlecenia, np. „Wymiana baterii”. */
export interface JobTemplate {
  id: string;
  name: string;
  description: string;
  estimatedHours: number | null;
  items: DocItem[];
  createdAt: number;
}

export type DocKind = 'wycena' | 'faktura' | 'rachunek';

export const DOC_KIND_LABELS: Record<DocKind, string> = {
  wycena: 'Wycena',
  faktura: 'Faktura VAT',
  rachunek: 'Rachunek',
};

export type PaymentStatus = 'nieoplacona' | 'czesciowo' | 'oplacona';

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  nieoplacona: 'Nieopłacona',
  czesciowo: 'Opłacona częściowo',
  oplacona: 'Opłacona',
};

export type QuoteStatus = 'robocza' | 'wyslana' | 'zaakceptowana' | 'odrzucona';

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  robocza: 'Robocza',
  wyslana: 'Wysłana',
  zaakceptowana: 'Zaakceptowana',
  odrzucona: 'Odrzucona',
};

export type PaymentMethod = 'przelew' | 'gotowka' | 'karta';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  przelew: 'Przelew',
  gotowka: 'Gotówka',
  karta: 'Karta',
};

/** Dane nabywcy zapisane w chwili wystawienia (dokument nie zmienia się po edycji klienta). */
export interface BuyerSnapshot {
  name: string;
  address: string;
  nip: string;
  phone: string;
  email: string;
}

/** Wycena (oferta) lub faktura / rachunek. */
export interface Doc {
  id: string;
  jobId: string;
  kind: DocKind;
  number: string;
  /** Numer kolejny w serii (okres + rodzaj). */
  seq: number;
  /** Klucz okresu numeracji, np. "2026-12" albo "2026". */
  period: string;
  issueDate: number;
  /** Data sprzedaży / wykonania usługi (faktura, rachunek). */
  saleDate: number | null;
  /** Termin płatności (faktura, rachunek) lub ważność oferty (wycena). */
  dueDate: number | null;
  items: DocItem[];
  notes: string;
  buyer: BuyerSnapshot;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Zapłacono (grosze brutto). */
  paidAmount: number;
  quoteStatus: QuoteStatus;
  /** Czy dokument pokazuje VAT (faktura VAT lub wycena płatnika VAT). Ustalane przy tworzeniu. */
  withVat: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Protokół odbioru prac z podpisem klienta. */
export interface Protocol {
  id: string;
  jobId: string;
  date: number;
  works: string;
  remarks: string;
  /** Czy klient odbiera prace bez zastrzeżeń. */
  noObjections: boolean;
  signerName: string;
  /** Podpis klienta (PNG). */
  signature: Blob;
  createdAt: number;
}

/** Notatka głosowa do zlecenia. */
export interface VoiceNote {
  id: string;
  jobId: string;
  blob: Blob;
  durationMs: number;
  createdAt: number;
}
