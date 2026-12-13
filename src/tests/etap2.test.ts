import { describe, expect, it } from 'vitest';
import { docTotals, isOverdue, itemNet, paymentStatusFor } from '../lib/vat';
import { canDeleteSalesDoc, formatDocNumber, isValidFormat, nextSeq, periodKey } from '../lib/numbering';
import { amountInWords, numberToWords } from '../lib/slownie';
import { googleCalendarLink, jobToIcs, jobsOnDay, startOfWeek, upcomingReminders, weekDays } from '../lib/calendar';
import type { DocItem, Job } from '../db/types';

const item = (qty: number, unitPrice: number, vat: DocItem['vat']): DocItem => ({ name: 'x', qty, unit: 'szt.', unitPrice, vat });

describe('sumy VAT', () => {
  it('wartość netto pozycji z ilością ułamkową', () => {
    expect(itemNet(item(2.5, 4999, 23))).toBe(12498); // 124,975 → 124,98 zł
  });
  it('grupuje po stawkach i liczy VAT od sumy netto', () => {
    const t = docTotals([item(1, 10000, 23), item(3, 3333, 23), item(1, 50000, 8), item(1, 2000, 'zw')]);
    expect(t.byRate.map((r) => r.rate)).toEqual([23, 8, 'zw']);
    const r23 = t.byRate[0];
    expect(r23.net).toBe(19999);
    expect(r23.vat).toBe(4600); // 45,9977 → 46,00
    expect(t.byRate[1].vat).toBe(4000);
    expect(t.byRate[2].vat).toBe(0);
    expect(t.net).toBe(19999 + 50000 + 2000);
    expect(t.gross).toBe(t.net + t.vat);
  });
  it('pusty dokument', () => {
    expect(docTotals([])).toEqual({ net: 0, vat: 0, gross: 0, byRate: [] });
  });
  it('status płatności', () => {
    expect(paymentStatusFor(0, 1000)).toBe('nieoplacona');
    expect(paymentStatusFor(500, 1000)).toBe('czesciowo');
    expect(paymentStatusFor(1000, 1000)).toBe('oplacona');
  });
  it('po terminie – liczone od końca dnia terminu', () => {
    const due = new Date(2026, 11, 10, 9).getTime();
    expect(isOverdue({ dueDate: due, paymentStatus: 'nieoplacona' }, new Date(2026, 11, 10, 22).getTime())).toBe(false);
    expect(isOverdue({ dueDate: due, paymentStatus: 'nieoplacona' }, new Date(2026, 11, 11, 0, 1).getTime())).toBe(true);
    expect(isOverdue({ dueDate: due, paymentStatus: 'oplacona' }, new Date(2026, 11, 20).getTime())).toBe(false);
  });
});

describe('numeracja dokumentów', () => {
  const d = new Date(2026, 2, 15).getTime();
  it('formatowanie tokenów', () => {
    expect(formatDocNumber('FV/{NR}/{MM}/{RRRR}', 7, d)).toBe('FV/7/03/2026');
    expect(formatDocNumber('{NR3}-{RR}', 7, d)).toBe('007-26');
  });
  it('okres numeracji', () => {
    expect(periodKey(d, 'miesiac')).toBe('2026-03');
    expect(periodKey(d, 'rok')).toBe('2026');
  });
  it('kolejny numer', () => {
    expect(nextSeq([])).toBe(1);
    expect(nextSeq([1, 2, 5])).toBe(6);
  });
  it('walidacja formatu', () => {
    expect(isValidFormat('FV/{NR}')).toBe(true);
    expect(isValidFormat('{NR3}/x')).toBe(true);
    expect(isValidFormat('FV/{MM}')).toBe(false);
  });
  it('usunąć można tylko ostatni dokument w okresie', () => {
    const series = [
      { seq: 1, period: '2026-03' },
      { seq: 2, period: '2026-03' },
      { seq: 1, period: '2026-04' },
    ];
    expect(canDeleteSalesDoc(series[1], series)).toBe(true);
    expect(canDeleteSalesDoc(series[0], series)).toBe(false);
    expect(canDeleteSalesDoc(series[2], series)).toBe(true);
  });
});

describe('kwota słownie', () => {
  it.each([
    [0, 'zero'],
    [1, 'jeden'],
    [12, 'dwanaście'],
    [215, 'dwieście piętnaście'],
    [1000, 'jeden tysiąc'],
    [2024, 'dwa tysiące dwadzieścia cztery'],
    [5013, 'pięć tysięcy trzynaście'],
    [22000, 'dwadzieścia dwa tysiące'],
    [1_250_000, 'jeden milion dwieście pięćdziesiąt tysięcy'],
  ])('%i → %s', (n, w) => expect(numberToWords(n)).toBe(w));
  it('kwota z groszami i odmianą', () => {
    expect(amountInWords(123450)).toBe('jeden tysiąc dwieście trzydzieści cztery złote 50/100');
    expect(amountInWords(100)).toBe('jeden złoty 00/100');
    expect(amountInWords(1205)).toBe('dwanaście złotych 05/100');
    expect(amountInWords(2200)).toBe('dwadzieścia dwa złote 00/100');
  });
});

describe('kalendarz', () => {
  const job = (p: Partial<Job>): Job => ({
    id: 'j', clientId: null, title: 'Malowanie, salon', description: 'Linia 1\nLinia 2', address: 'ul. Długa 1; Kraków',
    lat: null, lng: null, status: 'nowe', createdAt: 0, updatedAt: 0, scheduledAt: null, completedAt: null, price: null, estimatedHours: null, ...p,
  });
  it('tydzień od poniedziałku', () => {
    const sun = new Date(2026, 11, 13, 15).getTime(); // niedziela
    expect(new Date(startOfWeek(sun)).getDate()).toBe(7);
    expect(weekDays(sun).map((d) => new Date(d).getDate())).toEqual([7, 8, 9, 10, 11, 12, 13]);
  });
  it('zlecenia dnia – sortowanie i pomijanie anulowanych', () => {
    const day = new Date(2026, 11, 14).getTime();
    const jobs = [
      job({ id: 'b', scheduledAt: new Date(2026, 11, 14, 12).getTime() }),
      job({ id: 'a', scheduledAt: new Date(2026, 11, 14, 8).getTime() }),
      job({ id: 'c', scheduledAt: new Date(2026, 11, 14, 9).getTime(), status: 'anulowane' }),
      job({ id: 'd', scheduledAt: new Date(2026, 11, 15, 9).getTime() }),
    ];
    expect(jobsOnDay(jobs, day).map((j) => j.id)).toEqual(['a', 'b']);
  });
  it('przypomnienia dziś / jutro tylko dla aktywnych', () => {
    const now = new Date(2026, 11, 14, 7).getTime();
    const jobs = [
      job({ id: 'a', scheduledAt: new Date(2026, 11, 14, 10).getTime() }),
      job({ id: 'b', scheduledAt: new Date(2026, 11, 15, 10).getTime() }),
      job({ id: 'c', scheduledAt: new Date(2026, 11, 14, 11).getTime(), status: 'zakonczone' }),
    ];
    const r = upcomingReminders(jobs, now);
    expect(r.today.map((j) => j.id)).toEqual(['a']);
    expect(r.tomorrow.map((j) => j.id)).toEqual(['b']);
  });
  it('plik ICS z escapowaniem i alarmem', () => {
    const ics = jobToIcs(job({ scheduledAt: Date.UTC(2026, 11, 14, 9, 0), estimatedHours: 2 }), Date.UTC(2026, 0, 1))!;
    expect(ics).toContain('DTSTART:20261214T090000Z');
    expect(ics).toContain('DTEND:20261214T110000Z');
    expect(ics).toContain('SUMMARY:Malowanie\\, salon');
    expect(ics).toContain('DESCRIPTION:Linia 1\\nLinia 2');
    expect(ics).toContain('LOCATION:ul. Długa 1\; Kraków');
    expect(ics).toContain('TRIGGER:-PT60M');
    expect(jobToIcs(job({}))).toBeNull();
  });
  it('link Kalendarza Google', () => {
    const url = googleCalendarLink(job({ scheduledAt: Date.UTC(2026, 11, 14, 9, 0) }))!;
    expect(url).toContain('dates=20261214T090000Z%2F20261214T100000Z');
    expect(url).toContain('text=Malowanie%2C+salon');
  });
});
