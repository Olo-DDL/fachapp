/**
 * Logika pieniędzy: parsowanie kwot wpisywanych po polsku, przychód, zysk, zysk na godzinę.
 * Wszystkie kwoty w groszach (liczby całkowite).
 */
import type { Job } from '../db/types';

/**
 * Parsuje kwotę wpisaną przez użytkownika („1 234,50”, „1234.5”, „12 zł”) do groszy.
 * Zwraca null dla pustego lub nieprawidłowego tekstu.
 */
export function parseMoney(input: string): number | null {
  const cleaned = input
    .replace(/zł|pln/gi, '')
    .replace(/[\s ]/g, '')
    .replace(',', '.');
  if (cleaned === '') return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/** Grosze → tekst do pola formularza („1234,50”). */
export function moneyToInput(grosze: number | null): string {
  if (grosze === null) return '';
  const zl = (grosze / 100).toFixed(2).replace('.', ',');
  return zl.endsWith(',00') ? zl.slice(0, -3) : zl;
}

/** Parsuje liczbę dziesiętną („2,5”) – np. szacowane godziny. */
export function parseDecimal(input: string): number | null {
  const cleaned = input.replace(/[\s ]/g, '').replace(',', '.');
  if (cleaned === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

/**
 * Przychód ze zlecenia (netto, grosze).
 * Jeśli ustalono cenę – liczy się cena. W przeciwnym razie przepracowane godziny × stawka.
 */
export function jobRevenue(job: Pick<Job, 'price'>, workedMs: number, hourlyRate: number): number {
  if (job.price !== null) return job.price;
  return Math.round((workedMs / 3_600_000) * hourlyRate);
}

/** Zysk = przychód − koszty. */
export function profit(revenue: number, costs: number): number {
  return revenue - costs;
}

/** Zysk na godzinę (grosze/h). null, gdy brak zarejestrowanego czasu. */
export function profitPerHour(profitGrosze: number, workedMs: number): number | null {
  if (workedMs <= 0) return null;
  return Math.round(profitGrosze / (workedMs / 3_600_000));
}

/** Suma kwot. */
export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
