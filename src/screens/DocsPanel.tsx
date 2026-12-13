/** Zakładka „Dokumenty” w zleceniu: wyceny, faktury / rachunki, protokoły odbioru. */
import { DOC_KIND_LABELS, PAYMENT_STATUS_LABELS, QUOTE_STATUS_LABELS, type Doc, type Protocol, type Settings } from '../db/types';
import { docTotals, isOverdue } from '../lib/vat';
import { formatDate, formatPLN } from '../lib/format';
import { Icon } from '../components/Icon';

export function DocsPanel({ jobId, docs, protocols, settings }: { jobId: string; docs: Doc[]; protocols: Protocol[]; settings: Settings }) {
  const quotes = docs.filter((d) => d.kind === 'wycena').sort((a, b) => b.createdAt - a.createdAt);
  const sales = docs.filter((d) => d.kind !== 'wycena').sort((a, b) => b.createdAt - a.createdAt);
  const salesLabel = settings.vatPayer ? 'Faktura' : 'Rachunek';

  const row = (d: Doc) => {
    const t = docTotals(d.items);
    const amount = d.withVat ? t.gross : t.net;
    const overdue = d.kind !== 'wycena' && isOverdue(d);
    return (
      <li key={d.id}>
        <a href={`#/dokumenty/${d.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-slate-50">
          <span className="flex-1">
            <span className="block font-semibold">
              {DOC_KIND_LABELS[d.kind]} {d.number}
            </span>
            <span className={`block text-sm ${overdue ? 'font-bold text-red-700' : 'text-slate-700'}`}>
              {formatDate(d.issueDate)} · {d.kind === 'wycena' ? QUOTE_STATUS_LABELS[d.quoteStatus] : overdue ? 'Po terminie!' : PAYMENT_STATUS_LABELS[d.paymentStatus]}
            </span>
          </span>
          <span className="font-bold tabular-nums">{formatPLN(amount)}</span>
        </a>
      </li>
    );
  };

  return (
    <section aria-label="Dokumenty">
      <div className="mb-3 grid grid-cols-2 gap-2">
        <a className="btn-primary" href={`#/zlecenia/${jobId}/dokument/wycena`}>
          <Icon name="plus" /> Wycena
        </a>
        <a className="btn-primary" href={`#/zlecenia/${jobId}/dokument/sprzedaz`}>
          <Icon name="plus" /> {salesLabel}
        </a>
        <a className="btn-secondary col-span-2" href={`#/zlecenia/${jobId}/protokol`}>
          <Icon name="edit" /> Protokół odbioru z podpisem
        </a>
      </div>

      <h3 className="mb-1 text-lg font-bold">Wyceny ({quotes.length})</h3>
      {quotes.length ? <ul className="card mb-3 divide-y divide-slate-200 p-0">{quotes.map(row)}</ul> : <p className="card mb-3 text-slate-700">Brak wycen.</p>}

      <h3 className="mb-1 text-lg font-bold">Faktury i rachunki ({sales.length})</h3>
      {sales.length ? <ul className="card mb-3 divide-y divide-slate-200 p-0">{sales.map(row)}</ul> : <p className="card mb-3 text-slate-700">Brak dokumentów sprzedaży.</p>}

      <h3 className="mb-1 text-lg font-bold">Protokoły odbioru ({protocols.length})</h3>
      {protocols.length ? (
        <ul className="card divide-y divide-slate-200 p-0">
          {protocols.map((p) => (
            <li key={p.id}>
              <a href={`#/protokoly/${p.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-slate-50">
                <span className="flex-1 font-semibold">Protokół z {formatDate(p.date)}</span>
                <span className="text-sm text-slate-700">{p.noObjections ? 'bez zastrzeżeń' : 'z zastrzeżeniami'}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card text-slate-700">Brak protokołów.</p>
      )}
    </section>
  );
}
