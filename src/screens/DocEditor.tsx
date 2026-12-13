/**
 * Wycena / faktura / rachunek: tworzenie, edycja, PDF (podgląd i udostępnianie), płatności, status oferty.
 * Numer nadawany jest przy pierwszym zapisie (kolejny w serii).
 */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import {
  DOC_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  type BuyerSnapshot,
  type Doc,
  type DocItem,
  type DocKind,
  type Expense,
  type PaymentMethod,
  type QuoteStatus,
} from '../db/types';
import { createDoc, deleteDoc, docDeletable, getSettings, restoreDoc, updateDoc } from '../db/repo';
import { Header, Loading, NotFound, Page } from '../components/Layout';
import { SelectField, TextArea, TextField } from '../components/Field';
import { ItemsEditor } from '../components/ItemsEditor';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { navigate } from '../hooks/useRoute';
import { buyerFromClient, defaultDates, defaultItems, itemsFromExpenses, salesKind } from '../lib/docDefaults';
import { docTotals, isOverdue, paymentStatusFor } from '../lib/vat';
import { formatDate, formatPLN } from '../lib/format';
import { fromDateInput, toDateInput } from '../lib/time';
import { moneyToInput, parseMoney } from '../lib/money';
import { isValidEmail } from '../lib/validation';
import { humanError } from '../lib/errors';
import { docPdf } from '../lib/pdfService';
import { openBlob, safeFilename, shareOrDownload } from '../lib/share';

interface Draft {
  kind: DocKind;
  withVat: boolean;
  buyer: BuyerSnapshot;
  issueDate: string;
  saleDate: string;
  dueDate: string;
  paymentMethod: PaymentMethod;
  items: DocItem[];
  notes: string;
}

/** Nowy dokument dla zlecenia. `series`: 'wycena' albo 'sprzedaz'. `fromQuoteId` – kopiuj pozycje z wyceny. */
export function NewDoc({ jobId, series, fromQuoteId }: { jobId: string; series: string; fromQuoteId: string | null }) {
  const ctx = useLiveQuery(async () => {
    const job = await db.jobs.get(jobId);
    if (!job) return null;
    const [client, settings, entries, quotes, expenses] = await Promise.all([
      job.clientId ? db.clients.get(job.clientId) : undefined,
      getSettings(),
      db.timeEntries.where('jobId').equals(jobId).toArray(),
      db.docs.where('jobId').equals(jobId).filter((d) => d.kind === 'wycena').toArray(),
      db.expenses.where('jobId').equals(jobId).toArray(),
    ]);
    return { job, client, settings, entries, quotes, expenses };
  }, [jobId]);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (!ctx || draft) return;
    const { job, client, settings, entries, quotes } = ctx;
    const kind: DocKind = series === 'wycena' ? 'wycena' : salesKind(settings);
    const withVat = kind === 'faktura' || (kind === 'wycena' && settings.vatPayer);
    const src = fromQuoteId ? quotes.filter((q) => q.id === fromQuoteId) : quotes;
    const dates = defaultDates(kind, settings);
    setDraft({
      kind,
      withVat,
      buyer: buyerFromClient(client),
      issueDate: toDateInput(dates.issueDate),
      saleDate: dates.saleDate ? toDateInput(dates.saleDate) : '',
      dueDate: dates.dueDate ? toDateInput(dates.dueDate) : '',
      paymentMethod: 'przelew',
      items: defaultItems({ job, settings, entries, quotes: src, withVat }),
      notes: kind === 'wycena' ? (job.description ? `Zakres prac: ${job.description}` : '') : '',
    });
  }, [ctx, draft, series, fromQuoteId]);

  if (ctx === null) return <NotFound what="Zlecenie" back="/zlecenia" />;
  if (!ctx || !draft) return <Loading />;
  return <DocForm draft={draft} setDraft={setDraft} jobId={jobId} expenses={ctx.expenses} defaultVat={ctx.settings.defaultVat} />;
}

export function EditDoc({ id }: { id: string }) {
  const ctx = useLiveQuery(async () => {
    const doc = await db.docs.get(id);
    if (!doc) return null;
    const [settings, expenses] = await Promise.all([getSettings(), db.expenses.where('jobId').equals(doc.jobId).toArray()]);
    return { doc, settings, expenses };
  }, [id]);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (!ctx || draft) return;
    const d = ctx.doc;
    setDraft({
      kind: d.kind,
      withVat: d.withVat,
      buyer: d.buyer,
      issueDate: toDateInput(d.issueDate),
      saleDate: d.saleDate ? toDateInput(d.saleDate) : '',
      dueDate: d.dueDate ? toDateInput(d.dueDate) : '',
      paymentMethod: d.paymentMethod,
      items: d.items,
      notes: d.notes,
    });
  }, [ctx, draft]);

  if (ctx === null) return <NotFound what="Dokument" back="/zlecenia" />;
  if (!ctx || !draft) return <Loading />;
  return <DocForm draft={draft} setDraft={setDraft} jobId={ctx.doc.jobId} existing={ctx.doc} expenses={ctx.expenses} defaultVat={ctx.settings.defaultVat} />;
}

function DocForm({
  draft,
  setDraft,
  jobId,
  existing,
  expenses,
  defaultVat,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  jobId: string;
  existing?: Doc;
  expenses: Expense[];
  defaultVat: number;
}) {
  const toast = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [paidInput, setPaidInput] = useState(existing ? moneyToInput(existing.paidAmount) : '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });
  const setBuyer = (k: keyof BuyerSnapshot, v: string) => setDraft({ ...draft, buyer: { ...draft.buyer, [k]: v } });

  const isQuote = draft.kind === 'wycena';
  const totals = docTotals(draft.items);
  const amount = draft.withVat ? totals.gross : totals.net;
  const NEW_TITLES: Record<DocKind, string> = { wycena: 'Nowa wycena', faktura: 'Nowa faktura VAT', rachunek: 'Nowy rachunek' };
  const title = existing ? `${DOC_KIND_LABELS[existing.kind]} ${existing.number}` : NEW_TITLES[draft.kind];

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (draft.items.length === 0) e.items = 'Dodaj co najmniej jedną pozycję.';
    if (!isQuote && draft.buyer.name.trim().length < 2) e.buyerName = 'Podaj nabywcę (imię i nazwisko lub firmę).';
    if (draft.buyer.email.trim() && !isValidEmail(draft.buyer.email)) e.buyerEmail = 'Nieprawidłowy e-mail.';
    if (draft.buyer.nip.trim() && draft.buyer.nip.replace(/\D/g, '').length !== 10) e.buyerNip = 'NIP ma 10 cyfr.';
    if (!fromDateInput(draft.issueDate)) e.issueDate = 'Podaj datę wystawienia.';
    const issue = fromDateInput(draft.issueDate);
    const due = fromDateInput(draft.dueDate);
    if (issue && due && due < issue) e.dueDate = 'Termin nie może być przed datą wystawienia.';
    setErrors(e);
    if (Object.keys(e).length) toast.error(e.items ?? 'Popraw zaznaczone pola.');
    return Object.keys(e).length === 0;
  }

  function payload() {
    return {
      buyer: { name: draft.buyer.name.trim(), address: draft.buyer.address.trim(), nip: draft.buyer.nip.trim(), phone: draft.buyer.phone.trim(), email: draft.buyer.email.trim() },
      issueDate: fromDateInput(draft.issueDate)!,
      saleDate: isQuote ? null : fromDateInput(draft.saleDate),
      dueDate: fromDateInput(draft.dueDate),
      paymentMethod: draft.paymentMethod,
      items: draft.items,
      notes: draft.notes.trim(),
    };
  }

  async function save(): Promise<Doc | null> {
    if (!validate()) return null;
    try {
      if (existing) {
        const p = payload();
        await updateDoc(existing.id, { ...p, paymentStatus: paymentStatusFor(existing.paidAmount, docTotals(p.items)[existing.withVat ? 'gross' : 'net']) });
        toast.show('Zapisano dokument.');
        return { ...existing, ...p };
      }
      const doc = await createDoc({ ...payload(), jobId, kind: draft.kind, withVat: draft.withVat, paymentStatus: 'nieoplacona', paidAmount: 0, quoteStatus: 'robocza' });
      toast.show(`Zapisano: ${DOC_KIND_LABELS[doc.kind]} ${doc.number}`);
      navigate(`/dokumenty/${doc.id}`, true);
      return doc;
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się zapisać dokumentu.'));
      return null;
    }
  }

  async function pdfAction(mode: 'preview' | 'share') {
    if (!existing) return;
    setBusy(mode);
    try {
      const saved = await save();
      if (!saved) return;
      const settings = await getSettings();
      const blob = await docPdf({ ...existing, ...saved }, settings);
      const name = `${safeFilename(`${DOC_KIND_LABELS[existing.kind]} ${existing.number}`)}.pdf`;
      if (mode === 'preview') {
        if (!openBlob(blob)) toast.error('Przeglądarka zablokowała podgląd. Użyj „Udostępnij”.');
      } else {
        const res = await shareOrDownload(blob, name, `${DOC_KIND_LABELS[existing.kind]} ${existing.number}`, `${DOC_KIND_LABELS[existing.kind]} ${existing.number} – ${formatPLN(amount)}`);
        if (res === 'downloaded') toast.show('Zapisano PDF w Pobranych.');
        if (res !== 'cancelled' && existing.kind === 'wycena' && existing.quoteStatus === 'robocza') await updateDoc(existing.id, { quoteStatus: 'wyslana' });
      }
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się utworzyć PDF.'));
    } finally {
      setBusy(null);
    }
  }

  async function setPaid(paid: number) {
    if (!existing) return;
    try {
      await updateDoc(existing.id, { paidAmount: paid, paymentStatus: paymentStatusFor(paid, amount) });
      setPaidInput(moneyToInput(paid));
      toast.show(paid >= amount ? 'Oznaczono jako opłacone.' : 'Zapisano wpłatę.');
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  async function doDelete() {
    setConfirmDelete(false);
    if (!existing) return;
    try {
      const d = await deleteDoc(existing.id);
      navigate(`/zlecenia/${jobId}`, true);
      toast.show('Usunięto dokument.', { undo: d ? () => restoreDoc(d) : undefined });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  const overdue = existing && !isQuote && isOverdue(existing);

  return (
    <>
      <Header
        title={title}
        back={`/zlecenia/${jobId}`}
        actions={
          existing && (
            <button
              className="btn min-w-12 px-2 text-white active:bg-white/10"
              aria-label="Usuń dokument"
              onClick={async () => {
                if (await docDeletable(existing)) setConfirmDelete(true);
                else toast.error('Można usunąć tylko ostatnią fakturę lub rachunek w danym okresie, żeby nie było luk w numeracji.');
              }}
            >
              <Icon name="trash" />
            </button>
          )
        }
      />
      <Page>
        {existing && (
          <div className="card mb-3">
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-secondary" onClick={() => pdfAction('preview')} disabled={busy !== null}>
                {busy === 'preview' ? 'Tworzę…' : 'Podgląd PDF'}
              </button>
              <button className="btn-primary" onClick={() => pdfAction('share')} disabled={busy !== null}>
                <Icon name="upload" /> {busy === 'share' ? 'Tworzę…' : 'Udostępnij'}
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-700">„Udostępnij” otwiera menu Androida: WhatsApp, Gmail, Messenger, SMS (MMS) i inne.</p>

            {isQuote ? (
              <div className="mt-3">
                <SelectField
                  label="Status wyceny"
                  value={existing.quoteStatus}
                  onChange={async (v) => {
                    await updateDoc(existing.id, { quoteStatus: v as QuoteStatus });
                    toast.show(`Status: ${QUOTE_STATUS_LABELS[v as QuoteStatus]}`);
                  }}
                  options={Object.entries(QUOTE_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
                />
                <a className="btn-secondary w-full" href={`#/zlecenia/${jobId}/dokument/sprzedaz?z=${existing.id}`}>
                  Wystaw {draft.withVat ? 'fakturę' : 'rachunek'} z tej wyceny
                </a>
              </div>
            ) : (
              <div className="mt-3">
                <p className={`mb-2 font-bold ${overdue ? 'text-red-700' : existing.paymentStatus === 'oplacona' ? 'text-green-800' : ''}`} role="status">
                  {overdue ? 'Po terminie płatności!' : PAYMENT_STATUS_LABELS[existing.paymentStatus]} · zapłacono {formatPLN(existing.paidAmount)} z {formatPLN(amount)}
                </p>
                <div className="flex items-end gap-2">
                  <TextField className="flex-1" label="Wpłacono (zł)" inputMode="decimal" value={paidInput} onChange={(e) => setPaidInput(e.target.value)} />
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      const p = parseMoney(paidInput);
                      if (p === null || p < 0) toast.error('Wpisz kwotę wpłaty.');
                      else void setPaid(p);
                    }}
                  >
                    Zapisz
                  </button>
                </div>
                {existing.paymentStatus !== 'oplacona' && (
                  <button className="btn-primary mt-2 w-full" onClick={() => setPaid(amount)}>
                    Oznacz jako opłacone
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="card mb-3">
          {!existing && <p className="mb-3 text-sm text-slate-700">Numer zostanie nadany przy zapisie (kolejny w serii).</p>}
          {draft.kind === 'faktura' && !existing && (
            <p className="mb-3 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
              Faktury dla firm (B2B) od 2026/2027 r. trzeba wystawiać w KSeF. Ten PDF wystarczy dla klientów prywatnych. Integracja z KSeF jest planowana w Etapie 3.
            </p>
          )}
          <h2 className="mb-2 text-lg font-bold">{isQuote ? 'Zamawiający' : 'Nabywca'}</h2>
          <TextField label={isQuote ? 'Imię i nazwisko / firma' : 'Imię i nazwisko / firma *'} value={draft.buyer.name} onChange={(e) => setBuyer('name', e.target.value)} error={errors.buyerName} />
          <TextField label="Adres" value={draft.buyer.address} onChange={(e) => setBuyer('address', e.target.value)} />
          <div className="flex gap-2">
            <TextField className="mb-4 flex-1" label="NIP (firma)" inputMode="numeric" value={draft.buyer.nip} onChange={(e) => setBuyer('nip', e.target.value)} error={errors.buyerNip} />
            <TextField className="mb-4 flex-1" label="Telefon" type="tel" value={draft.buyer.phone} onChange={(e) => setBuyer('phone', e.target.value)} />
          </div>
          <TextField label="E-mail" type="email" value={draft.buyer.email} onChange={(e) => setBuyer('email', e.target.value)} error={errors.buyerEmail} />
        </div>

        <div className="card mb-3">
          <div className="flex gap-2">
            <TextField className="mb-4 flex-1" label="Data wystawienia" type="date" value={draft.issueDate} onChange={(e) => set('issueDate', e.target.value)} error={errors.issueDate} />
            {!isQuote && <TextField className="mb-4 flex-1" label="Data sprzedaży" type="date" value={draft.saleDate} onChange={(e) => set('saleDate', e.target.value)} />}
          </div>
          <div className="flex gap-2">
            <TextField className="mb-4 flex-1" label={isQuote ? 'Oferta ważna do' : 'Termin płatności'} type="date" value={draft.dueDate} onChange={(e) => set('dueDate', e.target.value)} error={errors.dueDate} />
            {!isQuote && (
              <div className="min-w-0 flex-1">
                <SelectField label="Płatność" value={draft.paymentMethod} onChange={(v) => set('paymentMethod', v as PaymentMethod)} options={Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))} />
              </div>
            )}
          </div>
        </div>

        <div className="card mb-3">
          <ItemsEditor items={draft.items} onChange={(items) => set('items', items)} withVat={draft.withVat} defaultVat={draft.withVat ? defaultVat : 'zw'} />
          {expenses.length > 0 && (
            <button type="button" className="btn-secondary mb-2 w-full" onClick={() => set('items', [...draft.items, ...itemsFromExpenses(expenses, draft.withVat ? defaultVat : 'zw')])}>
              + Dodaj materiały z kosztów zlecenia ({expenses.length})
            </button>
          )}
          {errors.items && <p className="font-semibold text-red-700">{errors.items}</p>}
        </div>

        <div className="card mb-3">
          <TextArea label="Uwagi na dokumencie" value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder={isQuote ? 'np. Zakres prac, termin realizacji, gwarancja' : 'np. Gwarancja 12 miesięcy'} />
          {existing && <p className="mb-3 text-sm text-slate-700">Wystawiono: {formatDate(existing.createdAt)}</p>}
          <button className="btn-primary w-full text-lg" onClick={save}>
            {existing ? 'Zapisz zmiany' : `Zapisz ${isQuote ? 'wycenę' : draft.withVat ? 'fakturę' : 'rachunek'}`}
          </button>
        </div>
      </Page>
      <ConfirmDialog
        open={confirmDelete}
        title="Usunąć dokument?"
        message="Dokument zostanie usunięty. Przez chwilę możesz to cofnąć."
        confirmLabel="Usuń"
        danger
        onConfirm={doDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
