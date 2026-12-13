/** Statystyki: przychód, koszty, zysk, zysk na godzinę oraz wykres za 7 lub 30 dni. */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { getSettings } from '../db/repo';
import { computeStats } from '../lib/stats';
import { formatDate, formatPLN } from '../lib/format';
import { formatDuration } from '../lib/time';
import { BottomNav, Header, Loading, Page } from '../components/Layout';
import { BarChart } from '../components/BarChart';
import { DOC_KIND_LABELS } from '../db/types';
import { docTotals, isOverdue } from '../lib/vat';

export function Stats({ path }: { path: string }) {
  const [days, setDays] = useState<7 | 30>(7);
  const stats = useLiveQuery(async () => {
    const [jobs, entries, expenses, settings] = await Promise.all([db.jobs.toArray(), db.timeEntries.toArray(), db.expenses.toArray(), getSettings()]);
    return computeStats({ jobs, entries, expenses, hourlyRate: settings.hourlyRate }, days);
  }, [days]);

  const unpaid = useLiveQuery(async () => {
    const docs = await db.docs.where('paymentStatus').anyOf(['nieoplacona', 'czesciowo']).filter((d) => d.kind !== 'wycena').toArray();
    return docs
      .map((d) => {
        const t = docTotals(d.items);
        return { d, due: (d.withVat ? t.gross : t.net) - d.paidAmount, overdue: isOverdue(d) };
      })
      .sort((a, b) => (a.d.dueDate ?? 0) - (b.d.dueDate ?? 0));
  });

  return (
    <>
      <Header title="Statystyki" />
      <Page>
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-200 p-1" role="group" aria-label="Okres">
          {([7, 30] as const).map((d) => (
            <button key={d} aria-pressed={days === d} className={`min-h-12 rounded-lg font-bold ${days === d ? 'bg-white text-brand-700 shadow' : 'text-slate-800'}`} onClick={() => setDays(d)}>
              {d} dni
            </button>
          ))}
        </div>

        {!stats ? (
          <Loading />
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-700">
              {formatDate(stats.from)} – {formatDate(stats.to - 1)} · kwoty netto
            </p>
            <dl className="mb-3 grid grid-cols-2 gap-3">
              <Tile label="Przychód" value={formatPLN(stats.revenue)} />
              <Tile label="Koszty" value={formatPLN(stats.costs)} />
              <Tile label="Zysk" value={formatPLN(stats.profit)} tone={stats.profit < 0 ? 'neg' : 'pos'} />
              <Tile label="Zysk na godzinę" value={stats.profitPerHour === null ? '—' : formatPLN(stats.profitPerHour)} />
              <Tile label="Czas pracy" value={formatDuration(stats.workedMs)} />
              <Tile label="Zakończone zlecenia" value={String(stats.jobsCompleted)} />
            </dl>
            <div className="card">
              <h2 className="mb-2 text-lg font-bold">Dzień po dniu</h2>
              {stats.revenue === 0 && stats.costs === 0 ? (
                <p className="text-slate-700">Brak przychodów i kosztów w tym okresie. Zakończ zlecenie lub dodaj koszt, aby zobaczyć wykres.</p>
              ) : (
                <BarChart days={stats.days} />
              )}
            </div>
            {unpaid && unpaid.length > 0 && (
              <section className="card mt-3" aria-labelledby="unpaid-h">
                <h2 id="unpaid-h" className="mb-1 text-lg font-bold">
                  Do zapłaty od klientów: {formatPLN(unpaid.reduce((s, u) => s + u.due, 0))}
                </h2>
                {unpaid.some((u) => u.overdue) && <p className="mb-2 font-semibold text-red-700">Po terminie: {unpaid.filter((u) => u.overdue).length}</p>}
                <ul className="divide-y divide-slate-200">
                  {unpaid.map(({ d, due, overdue }) => (
                    <li key={d.id}>
                      <a href={`#/dokumenty/${d.id}`} className="flex min-h-12 items-center gap-2 py-2 active:bg-slate-50">
                        <span className="flex-1">
                          <span className="block font-semibold">
                            {DOC_KIND_LABELS[d.kind]} {d.number}
                          </span>
                          <span className={`block text-sm ${overdue ? 'font-bold text-red-700' : 'text-slate-700'}`}>
                            {d.buyer.name || '—'}
                            {d.dueDate && <> · termin {formatDate(d.dueDate)}</>}
                          </span>
                        </span>
                        <span className="font-bold tabular-nums">{formatPLN(due)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="mt-3 text-sm text-slate-700">
              Przychód liczony jest w dniu zakończenia zlecenia (cena netto lub godziny × stawka). Koszty – według daty kosztu. Zysk/h = zysk okresu ÷ czas pracy w okresie.
            </p>
          </>
        )}
      </Page>
      <BottomNav path={path} />
    </>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'pos' | 'neg' }) {
  return (
    <div className="card">
      <dt className="text-sm text-slate-700">{label}</dt>
      <dd className={`text-xl font-bold ${tone === 'neg' ? 'text-red-700' : tone === 'pos' ? 'text-green-800' : ''}`}>{value}</dd>
    </div>
  );
}
