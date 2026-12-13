/**
 * Sumy dokumentów: wartości netto pozycji, VAT liczony od sumy netto w każdej stawce
 * (metoda „od sumy wartości netto”, typowa dla faktur), wartość brutto.
 * Wszystkie kwoty w groszach.
 */
import type { DocItem, VatRate } from '../db/types';

export interface RateTotal {
  rate: VatRate;
  net: number;
  vat: number;
  gross: number;
}

export interface DocTotals {
  net: number;
  vat: number;
  gross: number;
  byRate: RateTotal[];
}

/** Wartość netto pozycji = ilość × cena jednostkowa, zaokrąglona do grosza. */
export function itemNet(item: Pick<DocItem, 'qty' | 'unitPrice'>): number {
  return Math.round(item.qty * item.unitPrice);
}

export function vatOf(net: number, rate: VatRate): number {
  return rate === 'zw' ? 0 : Math.round((net * rate) / 100);
}

/** Wartość brutto pozycji (do wyświetlenia w tabeli; suma dokumentu liczona per stawka). */
export function itemGross(item: DocItem): number {
  const net = itemNet(item);
  return net + vatOf(net, item.vat);
}

export function rateLabel(rate: VatRate): string {
  return rate === 'zw' ? 'zw.' : `${rate}%`;
}

const RATE_ORDER = (r: VatRate) => (r === 'zw' ? -1 : r);

export function docTotals(items: DocItem[]): DocTotals {
  const groups = new Map<VatRate, number>();
  for (const it of items) groups.set(it.vat, (groups.get(it.vat) ?? 0) + itemNet(it));
  const byRate: RateTotal[] = [...groups.entries()]
    .sort((a, b) => RATE_ORDER(b[0]) - RATE_ORDER(a[0]))
    .map(([rate, net]) => {
      const vat = vatOf(net, rate);
      return { rate, net, vat, gross: net + vat };
    });
  return {
    net: byRate.reduce((s, r) => s + r.net, 0),
    vat: byRate.reduce((s, r) => s + r.vat, 0),
    gross: byRate.reduce((s, r) => s + r.gross, 0),
    byRate,
  };
}

/** Status płatności na podstawie wpłaconej kwoty. */
export function paymentStatusFor(paid: number, gross: number): 'nieoplacona' | 'czesciowo' | 'oplacona' {
  if (paid <= 0) return 'nieoplacona';
  if (paid >= gross) return 'oplacona';
  return 'czesciowo';
}

/** Czy dokument jest po terminie płatności. */
export function isOverdue(doc: { dueDate: number | null; paymentStatus: string }, now: number = Date.now()): boolean {
  if (doc.dueDate === null || doc.paymentStatus === 'oplacona') return false;
  const endOfDueDay = new Date(doc.dueDate);
  endOfDueDay.setHours(23, 59, 59, 999);
  return now > endOfDueDay.getTime();
}
