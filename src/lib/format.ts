/** Formatowanie w polskim formacie: waluta PLN, daty, liczby. */

const pln = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const num = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' });
const shortDay = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'numeric' });

/** Grosze → „1 234,50 zł”. */
export function formatPLN(grosze: number): string {
  return pln.format(grosze / 100);
}

export function formatNumber(n: number): string {
  return num.format(n);
}

export function formatDate(ts: number): string {
  return dateFmt.format(ts);
}

export function formatDateTime(ts: number): string {
  return dateTimeFmt.format(ts);
}

export function formatTime(ts: number): string {
  return timeFmt.format(ts);
}

export function formatShortDay(ts: number): string {
  return shortDay.format(ts);
}
