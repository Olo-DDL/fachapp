/** Baza klientów: wyszukiwanie, szybkie „Zadzwoń” i „Nawiguj”. */
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { BottomNav, EmptyState, Fab, Header, Loading, Page } from '../components/Layout';
import { Icon } from '../components/Icon';
import { navLink, telLink } from '../lib/links';

export function ClientsList({ path }: { path: string }) {
  const [query, setQuery] = useState('');
  const data = useLiveQuery(async () => {
    const [clients, jobs] = await Promise.all([db.clients.toArray(), db.jobs.toArray()]);
    const counts = new Map<string, number>();
    for (const j of jobs) if (j.clientId) counts.set(j.clientId, (counts.get(j.clientId) ?? 0) + 1);
    const collator = new Intl.Collator('pl');
    return { clients: clients.sort((a, b) => collator.compare(a.name, b.name)), counts };
  });

  const visible = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLocaleLowerCase('pl');
    if (!q) return data.clients;
    return data.clients.filter((c) => [c.name, c.phone, c.email, c.address].join(' ').toLocaleLowerCase('pl').includes(q));
  }, [data, query]);

  return (
    <>
      <Header title="Klienci" />
      <Page>
        <div className="relative mb-3">
          <label htmlFor="client-search" className="sr-only">
            Szukaj klientów
          </label>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-slate-600" />
          <input id="client-search" type="search" className="input pl-10" placeholder="Szukaj: nazwa, telefon, adres…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {!data ? (
          <Loading />
        ) : data.clients.length === 0 ? (
          <EmptyState icon="users" title="Brak klientów" text="Dodaj klienta przyciskiem +." action={<a className="btn-primary" href="#/klienci/nowy">Dodaj klienta</a>} />
        ) : visible.length === 0 ? (
          <EmptyState icon="search" title="Nic nie znaleziono" text="Spróbuj innej frazy." />
        ) : (
          <ul className="flex flex-col gap-3">
            {visible.map((c) => {
              const nav = navLink({ address: c.address });
              const count = data.counts.get(c.id) ?? 0;
              return (
                <li key={c.id} className="card p-0">
                  <a href={`#/klienci/${c.id}/edycja`} className="block rounded-t-2xl p-4 pb-2 active:bg-slate-50">
                    <h2 className="text-lg font-bold">{c.name}</h2>
                    {c.phone && <p className="text-slate-800">{c.phone}</p>}
                    {c.address && <p className="text-slate-800">{c.address}</p>}
                    <p className="text-sm text-slate-700">Zlecenia: {count}</p>
                  </a>
                  <div className="flex gap-2 px-4 pb-3">
                    {c.phone && (
                      <a href={telLink(c.phone)} className="btn-primary flex-1" aria-label={`Zadzwoń: ${c.name}`}>
                        <Icon name="phone" /> Zadzwoń
                      </a>
                    )}
                    {nav && (
                      <a href={nav} target="_blank" rel="noopener noreferrer" className="btn-secondary flex-1" aria-label={`Nawiguj do: ${c.name}`}>
                        <Icon name="nav" /> Nawiguj
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Page>
      <Fab href="#/klienci/nowy" label="Dodaj klienta" />
      <BottomNav path={path} />
    </>
  );
}
