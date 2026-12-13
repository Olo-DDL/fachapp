/**
 * Generowanie PDF w telefonie (bez internetu): wyceny, faktury / rachunki, protokoły odbioru.
 * pdf-lib + fontkit z osadzoną czcionką Liberation Sans (polskie znaki, licencja SIL OFL 1.1).
 * Moduł ładowany dynamicznie (import()), żeby nie spowalniać startu aplikacji.
 */
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { Doc, Job, Protocol, Settings } from '../db/types';
import { DOC_KIND_LABELS, PAYMENT_METHOD_LABELS } from '../db/types';
import { docTotals, itemGross, itemNet, rateLabel } from './vat';
import { amountInWords } from './slownie';

export interface PdfFonts {
  regular: ArrayBuffer | Uint8Array;
  bold: ArrayBuffer | Uint8Array;
}

export interface PdfImage {
  bytes: ArrayBuffer | Uint8Array;
  type: string; // image/png lub image/jpeg
}

/** Wczytuje czcionki (w aplikacji z katalogu /fonts, z pamięci podręcznej Service Workera). */
export async function loadFonts(base: string): Promise<PdfFonts> {
  const [r, b] = await Promise.all([
    fetch(`${base}fonts/LiberationSans-Regular.ttf`).then((x) => x.arrayBuffer()),
    fetch(`${base}fonts/LiberationSans-Bold.ttf`).then((x) => x.arrayBuffer()),
  ]);
  return { regular: r, bold: b };
}

// --- formatowanie (bez Intl.NumberFormat z twardą spacją, której font może nie mieć) ---

export function pdfMoney(grosze: number): string {
  const neg = grosze < 0;
  const abs = Math.abs(grosze);
  const zl = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${neg ? '-' : ''}${zl},${String(abs % 100).padStart(2, '0')} zł`;
}

function pdfQty(q: number): string {
  return String(Math.round(q * 1000) / 1000).replace('.', ',');
}

export function pdfDate(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

// --- prosty „pisarz” stron A4 z łamaniem tekstu i nowymi stronami ---

const A4: [number, number] = [595.28, 841.89];
const M = 40; // margines
const GRAY = rgb(0.35, 0.35, 0.35);
const LINE = rgb(0.75, 0.75, 0.75);
const DARK = rgb(0.1, 0.1, 0.1);

class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    public pdf: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
  ) {
    this.addPage();
  }
  get width() {
    return A4[0] - 2 * M;
  }
  addPage() {
    this.page = this.pdf.addPage(A4);
    this.y = A4[1] - M;
  }
  ensure(h: number) {
    if (this.y - h < M + 20) this.addPage();
  }
  /** Dzieli tekst na linie mieszczące się w szerokości. */
  wrap(text: string, size: number, maxW: number, f: PDFFont = this.font): string[] {
    const out: string[] = [];
    for (const para of sanitize(text).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const test = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(test, size) <= maxW) {
          line = test;
        } else {
          if (line) out.push(line);
          // bardzo długie słowo – tniemy na znaki
          let w = word;
          while (f.widthOfTextAtSize(w, size) > maxW && w.length > 1) {
            let cut = w.length - 1;
            while (cut > 1 && f.widthOfTextAtSize(w.slice(0, cut), size) > maxW) cut--;
            out.push(w.slice(0, cut));
            w = w.slice(cut);
          }
          line = w;
        }
      }
      out.push(line);
    }
    return out;
  }
  text(t: string, x: number, y: number, size = 10, f: PDFFont = this.font, color = DARK) {
    this.page.drawText(sanitize(t), { x, y, size, font: f, color });
  }
  textRight(t: string, xRight: number, y: number, size = 10, f: PDFFont = this.font) {
    const s = sanitize(t);
    this.text(s, xRight - f.widthOfTextAtSize(s, size), y, size, f);
  }
  /** Akapit z łamaniem; przesuwa kursor. */
  para(t: string, size = 10, f: PDFFont = this.font, x = M, maxW = this.width, color = DARK) {
    for (const line of this.wrap(t, size, maxW, f)) {
      this.ensure(size + 4);
      this.text(line, x, this.y - size, size, f, color);
      this.y -= size + 4;
    }
  }
  gap(h: number) {
    this.y -= h;
  }
  hr() {
    this.ensure(6);
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.5, color: LINE });
    this.y -= 6;
  }
}

/** Zastępuje znaki spoza czcionki (np. emoji) i twarde spacje, które psułyby PDF. */
export function sanitize(s: string): string {
  return s
    .replace(/[  ]/g, ' ')
    .replace(/\t/g, '  ')
    .replace(/\r/g, '')
    .replace(/[^\n -ɏ–-…€№]/g, '?');
}

async function setup(fonts: PdfFonts, title: string) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  pdf.setCreator('FachApp');
  pdf.setLanguage('pl-PL');
  const font = await pdf.embedFont(fonts.regular, { subset: true });
  const bold = await pdf.embedFont(fonts.bold, { subset: true });
  return { pdf, w: new Writer(pdf, font, bold) };
}

async function embedImage(pdf: PDFDocument, img: PdfImage | null | undefined): Promise<PDFImage | null> {
  if (!img) return null;
  try {
    return img.type.includes('png') ? await pdf.embedPng(img.bytes) : await pdf.embedJpg(img.bytes);
  } catch {
    return null; // uszkodzone logo nie blokuje dokumentu
  }
}

function partyLines(p: { name: string; address: string; nip: string; phone: string; email: string }): string[] {
  return [p.name, p.address, p.nip ? `NIP: ${p.nip}` : '', p.phone ? `tel. ${p.phone}` : '', p.email].filter(Boolean);
}

function sellerParty(s: Settings) {
  return {
    name: s.companyName || s.ownerName || '(uzupełnij dane firmy w Ustawieniach)',
    address: s.address,
    nip: s.nip,
    phone: s.phone,
    email: s.email,
  };
}

/** Nagłówek: logo, tytuł, daty, sprzedawca / nabywca. */
async function header(w: Writer, opts: { title: string; dates: [string, string][]; logo: PDFImage | null; left: [string, string[]]; right: [string, string[]] }) {
  const top = w.y;
  if (opts.logo) {
    const scale = Math.min(140 / opts.logo.width, 60 / opts.logo.height, 1);
    const lw = opts.logo.width * scale;
    const lh = opts.logo.height * scale;
    w.page.drawImage(opts.logo, { x: M, y: top - lh, width: lw, height: lh });
  }
  const xr = A4[0] - M;
  w.textRight(opts.title, xr, top - 16, 16, w.bold);
  let y = top - 34;
  for (const [k, v] of opts.dates) {
    w.textRight(`${k}: ${v}`, xr, y, 9);
    y -= 13;
  }
  w.y = Math.min(y, top - 64) - 10;
  w.hr();
  w.gap(4);

  const colW = (w.width - 20) / 2;
  const startY = w.y;
  const block = (label: string, lines: string[], x: number) => {
    let yy = startY;
    w.text(label, x, yy - 9, 9, w.bold, GRAY);
    yy -= 22;
    lines.forEach((l, i) => {
      for (const wl of w.wrap(l, 10, colW, i === 0 ? w.bold : w.font)) {
        w.text(wl, x, yy, 10, i === 0 ? w.bold : w.font);
        yy -= 13;
      }
    });
    return yy;
  };
  const y1 = block(opts.left[0], opts.left[1], M);
  const y2 = block(opts.right[0], opts.right[1], M + colW + 20);
  w.y = Math.min(y1, y2) - 8;
}

interface Col {
  title: string;
  width: number; // ułamek szerokości
  align: 'left' | 'right';
}

function table(w: Writer, cols: Col[], rows: string[][], boldLast = false) {
  const size = 9;
  const xs: number[] = [];
  let x = M;
  for (const c of cols) {
    xs.push(x);
    x += c.width * w.width;
  }
  const drawRow = (cells: string[], f: PDFFont, fill?: boolean) => {
    const wrapped = cells.map((c, i) => w.wrap(c, size, cols[i].width * w.width - 6, f));
    const h = Math.max(...wrapped.map((l) => l.length)) * (size + 3) + 6;
    w.ensure(h);
    if (fill) w.page.drawRectangle({ x: M, y: w.y - h, width: w.width, height: h, color: rgb(0.93, 0.93, 0.93) });
    wrapped.forEach((lines, i) => {
      lines.forEach((line, li) => {
        const ty = w.y - 4 - (li + 1) * (size + 3) + 3;
        if (cols[i].align === 'right') w.textRight(line, xs[i] + cols[i].width * w.width - 3, ty, size, f);
        else w.text(line, xs[i] + 3, ty, size, f);
      });
    });
    w.y -= h;
    w.page.drawLine({ start: { x: M, y: w.y }, end: { x: M + w.width, y: w.y }, thickness: 0.4, color: LINE });
  };
  drawRow(
    cols.map((c) => c.title),
    w.bold,
    true,
  );
  rows.forEach((r, i) => drawRow(r, boldLast && i === rows.length - 1 ? w.bold : w.font));
}

function footer(w: Writer, note: string) {
  const pages = w.pdf.getPages();
  pages.forEach((p, i) => {
    const t = sanitize(`${note} · strona ${i + 1} z ${pages.length}`);
    p.drawText(t, { x: M, y: 22, size: 7, font: w.font, color: GRAY });
  });
}

/** Wycena / faktura VAT / rachunek. */
export async function buildDocPdf(doc: Doc, seller: Settings, fonts: PdfFonts, logo?: PdfImage | null): Promise<Uint8Array> {
  const title = `${DOC_KIND_LABELS[doc.kind]} nr ${doc.number}`;
  const { pdf, w } = await setup(fonts, title);
  const img = await embedImage(pdf, logo);
  const dates: [string, string][] = [['Data wystawienia', pdfDate(doc.issueDate)]];
  if (doc.kind !== 'wycena' && doc.saleDate) dates.push(['Data sprzedaży', pdfDate(doc.saleDate)]);
  if (doc.kind === 'wycena' && doc.dueDate) dates.push(['Oferta ważna do', pdfDate(doc.dueDate)]);
  await header(w, {
    title,
    dates,
    logo: img,
    left: [doc.kind === 'wycena' ? 'WYKONAWCA' : 'SPRZEDAWCA', partyLines(sellerParty(seller))],
    right: [doc.kind === 'wycena' ? 'ZAMAWIAJĄCY' : 'NABYWCA', partyLines(doc.buyer).length ? partyLines(doc.buyer) : ['—']],
  });

  const totals = docTotals(doc.items);
  if (doc.withVat) {
    table(
      w,
      [
        { title: 'Lp.', width: 0.05, align: 'right' },
        { title: 'Nazwa', width: 0.33, align: 'left' },
        { title: 'Ilość', width: 0.07, align: 'right' },
        { title: 'J.m.', width: 0.07, align: 'left' },
        { title: 'Cena netto', width: 0.12, align: 'right' },
        { title: 'Wartość netto', width: 0.13, align: 'right' },
        { title: 'VAT', width: 0.07, align: 'right' },
        { title: 'Wartość brutto', width: 0.16, align: 'right' },
      ],
      doc.items.map((it, i) => [String(i + 1), it.name, pdfQty(it.qty), it.unit, pdfMoney(it.unitPrice), pdfMoney(itemNet(it)), rateLabel(it.vat), pdfMoney(itemGross(it))]),
    );
    w.gap(10);
    // Zestawienie wg stawek (wymagane na fakturze).
    const sumCols: Col[] = [
      { title: 'Stawka VAT', width: 0.25, align: 'left' },
      { title: 'Wartość netto', width: 0.25, align: 'right' },
      { title: 'Kwota VAT', width: 0.25, align: 'right' },
      { title: 'Wartość brutto', width: 0.25, align: 'right' },
    ];
    table(
      w,
      sumCols,
      [...totals.byRate.map((r) => [rateLabel(r.rate), pdfMoney(r.net), pdfMoney(r.vat), pdfMoney(r.gross)]), ['Razem', pdfMoney(totals.net), pdfMoney(totals.vat), pdfMoney(totals.gross)]],
      true,
    );
  } else {
    table(
      w,
      [
        { title: 'Lp.', width: 0.06, align: 'right' },
        { title: 'Nazwa', width: 0.46, align: 'left' },
        { title: 'Ilość', width: 0.1, align: 'right' },
        { title: 'J.m.', width: 0.08, align: 'left' },
        { title: 'Cena', width: 0.14, align: 'right' },
        { title: 'Wartość', width: 0.16, align: 'right' },
      ],
      doc.items.map((it, i) => [String(i + 1), it.name, pdfQty(it.qty), it.unit, pdfMoney(it.unitPrice), pdfMoney(itemNet(it))]),
    );
  }

  w.gap(14);
  w.ensure(60);
  const label = doc.kind === 'wycena' ? 'Wartość oferty' : 'Do zapłaty';
  const amount = doc.withVat ? totals.gross : totals.net;
  w.text(`${label}: ${pdfMoney(amount)}${doc.withVat && doc.kind === 'wycena' ? ' brutto' : ''}`, M, w.y - 14, 14, w.bold);
  w.gap(22);
  w.para(`Słownie: ${amountInWords(amount)}`, 9, w.font, M, w.width, GRAY);
  w.gap(6);

  if (doc.kind !== 'wycena') {
    w.para(`Forma płatności: ${PAYMENT_METHOD_LABELS[doc.paymentMethod]}${doc.dueDate ? `   ·   Termin płatności: ${pdfDate(doc.dueDate)}` : ''}`, 10);
    if (doc.paymentMethod === 'przelew' && seller.bankAccount) w.para(`Numer konta: ${seller.bankAccount}`, 10, w.bold);
    if (doc.paidAmount > 0) {
      w.para(`Zapłacono: ${pdfMoney(doc.paidAmount)}   ·   Pozostało: ${pdfMoney(Math.max(0, amount - doc.paidAmount))}`, 10);
    }
    if (!doc.withVat && seller.vatExemptionNote) {
      w.gap(4);
      w.para(seller.vatExemptionNote, 9, w.font, M, w.width, GRAY);
    }
  } else if (!doc.withVat) {
    w.para('Ceny nie zawierają podatku VAT (sprzedawca zwolniony z VAT).', 9, w.font, M, w.width, GRAY);
  }

  if (doc.notes.trim()) {
    w.gap(8);
    w.para('Uwagi', 10, w.bold);
    w.para(doc.notes, 10);
  }

  if (doc.kind !== 'wycena') {
    w.gap(40);
    w.ensure(40);
    const half = w.width / 2;
    const ly = w.y;
    w.page.drawLine({ start: { x: M + 10, y: ly }, end: { x: M + half - 30, y: ly }, thickness: 0.5, color: GRAY });
    w.page.drawLine({ start: { x: M + half + 30, y: ly }, end: { x: M + w.width - 10, y: ly }, thickness: 0.5, color: GRAY });
    w.text('Wystawił(a)', M + 10, ly - 12, 8, w.font, GRAY);
    w.text('Odebrał(a)', M + half + 30, ly - 12, 8, w.font, GRAY);
    w.y = ly - 20;
  }

  footer(w, `${title} · wygenerowano w FachApp`);
  return pdf.save();
}

/** Protokół odbioru prac z podpisem klienta. */
export async function buildProtocolPdf(
  protocol: Protocol,
  job: Pick<Job, 'title' | 'address'>,
  buyer: { name: string; address: string; nip: string; phone: string; email: string },
  seller: Settings,
  fonts: PdfFonts,
  signaturePng: Uint8Array | ArrayBuffer,
  logo?: PdfImage | null,
): Promise<Uint8Array> {
  const title = 'Protokół odbioru prac';
  const { pdf, w } = await setup(fonts, title);
  const img = await embedImage(pdf, logo);
  await header(w, {
    title,
    dates: [['Data odbioru', pdfDate(protocol.date)]],
    logo: img,
    left: ['WYKONAWCA', partyLines(sellerParty(seller))],
    right: ['ZAMAWIAJĄCY', partyLines(buyer).length ? partyLines(buyer) : [protocol.signerName]],
  });
  w.para('Zlecenie', 10, w.bold);
  w.para(`${job.title}${job.address ? ` – ${job.address}` : ''}`, 10);
  w.gap(8);
  w.para('Zakres wykonanych prac', 10, w.bold);
  w.para(protocol.works || '—', 10);
  w.gap(8);
  w.para('Uwagi / zastrzeżenia', 10, w.bold);
  w.para(protocol.remarks || 'brak', 10);
  w.gap(10);
  w.para(
    protocol.noObjections
      ? 'Zamawiający potwierdza odbiór wykonanych prac bez zastrzeżeń.'
      : 'Zamawiający potwierdza odbiór wykonanych prac z zastrzeżeniami wymienionymi powyżej.',
    11,
    w.bold,
  );

  w.gap(20);
  w.ensure(120);
  const sig = await pdf.embedPng(signaturePng);
  const scale = Math.min(220 / sig.width, 90 / sig.height);
  const half = w.width / 2;
  const sx = M + half + 30;
  const baseY = w.y - 95;
  w.page.drawImage(sig, { x: sx, y: baseY + 4, width: sig.width * scale, height: sig.height * scale });
  w.page.drawLine({ start: { x: M + 10, y: baseY }, end: { x: M + half - 30, y: baseY }, thickness: 0.5, color: GRAY });
  w.page.drawLine({ start: { x: sx, y: baseY }, end: { x: M + w.width - 10, y: baseY }, thickness: 0.5, color: GRAY });
  w.text('Wykonawca', M + 10, baseY - 12, 8, w.font, GRAY);
  w.text(`Zamawiający: ${protocol.signerName}`, sx, baseY - 12, 8, w.font, GRAY);
  w.text(`Podpisano elektronicznie na ekranie: ${pdfDate(protocol.createdAt)}`, sx, baseY - 24, 7, w.font, GRAY);
  w.y = baseY - 30;

  footer(w, `${title} · wygenerowano w FachApp`);
  return pdf.save();
}
