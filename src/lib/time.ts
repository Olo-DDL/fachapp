/**
 * Logika czasu pracy: sumowanie sesji, formatowanie, konwersje dla pól formularza.
 * Funkcje są czyste (bez dostępu do bazy) – łatwe do testowania.
 */
import type { TimeEntry } from '../db/types';

const MS_MIN = 60_000;
const MS_HOUR = 3_600_000;

/** Czas trwania sesji w ms. Sesja trwająca (stop = null) liczona jest do `now`. Ujemne wyniki → 0. */
export function entryDuration(entry: Pick<TimeEntry, 'start' | 'stop'>, now: number = Date.now()): number {
  const end = entry.stop ?? now;
  return Math.max(0, end - entry.start);
}

/** Suma czasu wszystkich sesji w ms. */
export function totalDuration(entries: Pick<TimeEntry, 'start' | 'stop'>[], now: number = Date.now()): number {
  return entries.reduce((sum, e) => sum + entryDuration(e, now), 0);
}

/** Zamiana ms na godziny (liczba zmiennoprzecinkowa). */
export function msToHours(ms: number): number {
  return ms / MS_HOUR;
}

/** Format „H:MM:SS” – do licznika timera. */
export function formatClock(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Format „2 h 05 min” – do list i podsumowań. */
export function formatDuration(ms: number): string {
  const totalMin = Math.round(Math.max(0, ms) / MS_MIN);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

/** Zwraca uruchomioną sesję (stop = null), jeśli istnieje. */
export function runningEntry<T extends Pick<TimeEntry, 'stop'>>(entries: T[]): T | undefined {
  return entries.find((e) => e.stop === null);
}

/** Konwersja znacznika czasu na wartość dla <input type="datetime-local"> (czas lokalny). */
export function toDateTimeLocal(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Odwrotność toDateTimeLocal. Zwraca null dla pustej lub błędnej wartości. */
export function fromDateTimeLocal(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

/** Walidacja ręcznie poprawionej sesji. Zwraca komunikat błędu lub null. */
export function validateEntryRange(start: number | null, stop: number | null, now: number = Date.now()): string | null {
  if (start === null) return 'Podaj początek pracy.';
  if (stop === null) return 'Podaj koniec pracy.';
  if (stop <= start) return 'Koniec musi być później niż początek.';
  if (stop - start > 24 * MS_HOUR) return 'Jedna sesja nie może trwać dłużej niż 24 godziny.';
  if (start > now + MS_MIN) return 'Początek nie może być w przyszłości.';
  return null;
}

/** Początek dnia (00:00 czasu lokalnego) dla podanego znacznika czasu. */
export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Dodaje n dni kalendarzowych (bezpieczne przy zmianie czasu letni/zimowy). */
export function addDays(ts: number, n: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** Znacznik czasu → wartość <input type="date"> (RRRR-MM-DD, czas lokalny). */
export function toDateInput(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Wartość <input type="date"> → znacznik czasu (południe, żeby uniknąć problemów ze strefą). null dla pustej. */
export function fromDateInput(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime();
}
