/** Domyślna zawartość nowych dokumentów (pozycje, nabywca, terminy) na podstawie zlecenia. */
import type { BuyerSnapshot, Client, Doc, DocItem, DocKind, Expense, Job, Settings, VatRate } from '../db/types';
import { addDays } from './time';
import { totalDuration } from './time';
import type { TimeEntry } from '../db/types';

export function buyerFromClient(c: Client | undefined | null): BuyerSnapshot {
  return { name: c?.name ?? '', address: c?.address ?? '', nip: c?.nip ?? '', phone: c?.phone ?? '', email: c?.email ?? '' };
}

/** Rodzaj dokumentu sprzedaży wg ustawień: płatnik VAT → faktura, inaczej rachunek. */
export function salesKind(s: Settings): DocKind {
  return s.vatPayer ? 'faktura' : 'rachunek';
}

/**
 * Pozycje startowe: z zaakceptowanej (lub ostatniej) wyceny, a gdy jej brak – z ceny zlecenia
 * albo z przepracowanych godzin × stawka.
 */
export function defaultItems(opts: { job: Job; settings: Settings; entries: TimeEntry[]; quotes: Doc[]; withVat: boolean }): DocItem[] {
  const vat: VatRate = opts.withVat ? opts.settings.defaultVat : 'zw';
  const fix = (items: DocItem[]) => items.map((i) => ({ ...i, vat: opts.withVat ? i.vat : 'zw' as VatRate }));
  const quote = opts.quotes.find((q) => q.quoteStatus === 'zaakceptowana') ?? [...opts.quotes].sort((a, b) => b.createdAt - a.createdAt)[0];
  if (quote) return fix(quote.items);
  if (opts.job.items?.length) return fix(opts.job.items);
  if (opts.job.price !== null) return [{ name: opts.job.title, qty: 1, unit: 'usł.', unitPrice: opts.job.price, vat }];
  const hours = Math.round((totalDuration(opts.entries) / 3_600_000) * 100) / 100;
  if (hours > 0) return [{ name: `Robocizna – ${opts.job.title}`, qty: hours, unit: 'h', unitPrice: opts.settings.hourlyRate, vat }];
  if (opts.job.estimatedHours) return [{ name: `Robocizna – ${opts.job.title}`, qty: opts.job.estimatedHours, unit: 'h', unitPrice: opts.settings.hourlyRate, vat }];
  return [];
}

/** Koszty zlecenia jako pozycje dokumentu (materiały refakturowane po cenie zakupu netto). */
export function itemsFromExpenses(expenses: Expense[], vat: VatRate): DocItem[] {
  return expenses.map((e) => ({ name: e.name, qty: 1, unit: 'szt.', unitPrice: e.amount, vat }));
}

export function defaultDates(kind: DocKind, settings: Settings, now: number = Date.now()) {
  if (kind === 'wycena') return { issueDate: now, saleDate: null, dueDate: addDays(now, 14) };
  return { issueDate: now, saleDate: now, dueDate: addDays(now, settings.paymentDays) };
}
