import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDocPdf, buildProtocolPdf, pdfMoney, sanitize } from '../lib/pdf';
import { DEFAULT_SETTINGS, type Doc } from '../db/types';

const fonts = {
  regular: readFileSync('public/fonts/LiberationSans-Regular.ttf'),
  bold: readFileSync('public/fonts/LiberationSans-Bold.ttf'),
};
const png = readFileSync('public/pwa-192.png');

const doc: Doc = {
  id: 'd1', jobId: 'j1', kind: 'faktura', number: 'FV/1/12/2026', seq: 1, period: '2026-12',
  issueDate: Date.UTC(2026, 11, 13), saleDate: Date.UTC(2026, 11, 12), dueDate: Date.UTC(2026, 11, 20),
  items: [
    { name: 'Wymiana baterii umywalkowej – robocizna', qty: 1, unit: 'usł.', unitPrice: 25000, vat: 8 },
    { name: 'Bateria Grohe Eurosmart z długą nazwą, która musi się zawinąć w tabeli żółć gęślą jaźń', qty: 1, unit: 'szt.', unitPrice: 32999, vat: 23 },
  ],
  notes: 'Gwarancja 12 miesięcy.', buyer: { name: 'Jan Kowalski', address: 'ul. Długa 5, Kraków', nip: '', phone: '600100200', email: '' },
  paymentMethod: 'przelew', paymentStatus: 'nieoplacona', paidAmount: 0, quoteStatus: 'robocza', withVat: true, createdAt: 0, updatedAt: 0,
};
const seller = { ...DEFAULT_SETTINGS, companyName: 'Hydro-Pol Łukasz Żółć', nip: '1234567890', bankAccount: '12 3456 7890 1234 5678 9012 3456' };

const isPdf = (b: Uint8Array) => new TextDecoder().decode(b.slice(0, 5)) === '%PDF-';

describe('PDF', () => {
  it('faktura VAT z logo i polskimi znakami', async () => {
    const bytes = await buildDocPdf(doc, seller, fonts, { bytes: png, type: 'image/png' });
    expect(isPdf(bytes)).toBe(true);
    expect(bytes.length).toBeLessThan(200_000); // czcionka osadzona jako podzbiór
  });
  it('rachunek bez VAT i wycena', async () => {
    expect(isPdf(await buildDocPdf({ ...doc, kind: 'rachunek', withVat: false, items: doc.items.map((i) => ({ ...i, vat: 'zw' as const })) }, { ...seller, vatPayer: false }, fonts))).toBe(true);
    expect(isPdf(await buildDocPdf({ ...doc, kind: 'wycena', number: 'WYC/1/2026' }, seller, fonts))).toBe(true);
  });
  it('wiele pozycji – kolejne strony', async () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ ...doc.items[0], name: `Pozycja ${i + 1}` }));
    expect(isPdf(await buildDocPdf({ ...doc, items: many }, seller, fonts))).toBe(true);
  });
  it('protokół odbioru z podpisem', async () => {
    const bytes = await buildProtocolPdf(
      { id: 'p', jobId: 'j1', date: Date.UTC(2026, 11, 13), works: 'Wymiana baterii', remarks: '', noObjections: true, signerName: 'Jan Kowalski', signature: new Blob(), createdAt: 0 },
      { title: 'Wymiana baterii', address: 'ul. Długa 5' }, doc.buyer, seller, fonts, png,
    );
    expect(isPdf(bytes)).toBe(true);
  });
  it('formatowanie i czyszczenie tekstu', () => {
    expect(pdfMoney(123456789)).toBe('1 234 567,89 zł');
    expect(pdfMoney(-5)).toBe('-0,05 zł');
    expect(sanitize('Żółć 👍 ok')).toBe('Żółć ?? ok');
  });
});
