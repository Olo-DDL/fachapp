/**
 * Numeracja dokumentów.
 * Tokeny formatu: {NR} – numer kolejny, {NR3} – numer z zerami (001), {MM} – miesiąc, {RRRR} – rok, {RR} – rok 2-cyfrowy.
 * Faktury i rachunki mają wspólną serię „sprzedaż” (bez dziur i duplikatów), wyceny – własną.
 */

export type Reset = 'miesiac' | 'rok';

/** Klucz okresu numeracji: "2026-12" (co miesiąc) lub "2026" (co rok). */
export function periodKey(date: number, reset: Reset): string {
  const d = new Date(date);
  const y = String(d.getFullYear());
  return reset === 'rok' ? y : `${y}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatDocNumber(format: string, seq: number, date: number): string {
  const d = new Date(date);
  return format
    .replace(/\{NR3\}/g, String(seq).padStart(3, '0'))
    .replace(/\{NR\}/g, String(seq))
    .replace(/\{MM\}/g, String(d.getMonth() + 1).padStart(2, '0'))
    .replace(/\{RRRR\}/g, String(d.getFullYear()))
    .replace(/\{RR\}/g, String(d.getFullYear()).slice(2));
}

/** Kolejny numer w serii = największy istniejący + 1 (luki po usunięciu ostatniego nie powstają). */
export function nextSeq(existing: number[]): number {
  return existing.length ? Math.max(...existing) + 1 : 1;
}

export function isValidFormat(format: string): boolean {
  return /\{NR3?\}/.test(format);
}

/** Dokument sprzedaży można usunąć tylko, gdy jest ostatni w swojej serii (żeby nie było luk w numeracji). */
export function canDeleteSalesDoc(doc: { seq: number; period: string }, sameSeries: { seq: number; period: string }[]): boolean {
  const inPeriod = sameSeries.filter((d) => d.period === doc.period).map((d) => d.seq);
  return doc.seq === Math.max(doc.seq, ...inPeriod);
}
