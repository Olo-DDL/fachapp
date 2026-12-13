/** Cennik usług i materiałów – używany przy wycenach, fakturach i szablonach. */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { UNITS, VAT_RATES, type PriceItem } from '../db/types';
import { deletePriceItem, getSettings, restorePriceItem, savePriceItem } from '../db/repo';
import { EmptyState, Header, Loading, Page } from '../components/Layout';
import { Dialog } from '../components/Dialog';
import { SelectField, TextField } from '../components/Field';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { vatFromString, vatToString } from '../components/ItemsEditor';
import { formatPLN } from '../lib/format';
import { moneyToInput, parseMoney } from '../lib/money';
import { rateLabel } from '../lib/vat';
import { humanError } from '../lib/errors';

interface FormState {
  id?: string;
  name: string;
  unit: string;
  price: string;
  vat: string;
  errors: Partial<Record<'name' | 'price', string>>;
}

export function PriceList() {
  const toast = useToast();
  const items = useLiveQuery(() => db.priceItems.orderBy('name').toArray());
  const settings = useLiveQuery(() => getSettings());
  const [form, setForm] = useState<FormState | null>(null);
  const [query, setQuery] = useState('');

  const visible = (items ?? []).filter((i) => i.name.toLocaleLowerCase('pl').includes(query.trim().toLocaleLowerCase('pl')));

  async function submit() {
    if (!form) return;
    const price = parseMoney(form.price);
    const errors: FormState['errors'] = {};
    if (form.name.trim().length < 2) errors.name = 'Podaj nazwę (min. 2 znaki).';
    if (price === null || price < 0) errors.price = 'Podaj cenę, np. 150 lub 49,99.';
    if (Object.keys(errors).length) {
      setForm({ ...form, errors });
      return;
    }
    try {
      await savePriceItem({ name: form.name.trim(), unit: form.unit, price: price!, vat: vatFromString(form.vat) }, form.id);
      toast.show(form.id ? 'Zapisano pozycję.' : 'Dodano do cennika.');
      setForm(null);
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  async function remove(id: string) {
    try {
      const removed = await deletePriceItem(id);
      setForm(null);
      toast.show('Usunięto z cennika.', { undo: removed ? () => restorePriceItem(removed) : undefined });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  const edit = (p: PriceItem) => setForm({ id: p.id, name: p.name, unit: p.unit, price: moneyToInput(p.price), vat: vatToString(p.vat), errors: {} });

  return (
    <>
      <Header
        title="Cennik usług"
        back="/ustawienia"
        actions={
          <button
            className="btn min-w-12 px-2 text-white active:bg-white/10"
            aria-label="Dodaj pozycję cennika"
            onClick={() => setForm({ name: '', unit: 'usł.', price: '', vat: vatToString(settings?.vatPayer === false ? 'zw' : (settings?.defaultVat ?? 8)), errors: {} })}
          >
            <Icon name="plus" className="h-7 w-7" />
          </button>
        }
      />
      <Page>
        {!items ? (
          <Loading />
        ) : items.length === 0 ? (
          <EmptyState
            icon="receipt"
            title="Cennik jest pusty"
            text="Dodaj usługi i materiały, których często używasz, np. „Montaż gniazdka – 60 zł/szt.”."
            action={
              <button className="btn-primary" onClick={() => setForm({ name: '', unit: 'usł.', price: '', vat: vatToString(settings?.defaultVat ?? 8), errors: {} })}>
                Dodaj pozycję
              </button>
            }
          />
        ) : (
          <>
            <TextField label="Szukaj w cenniku" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            <ul className="card divide-y divide-slate-200 p-0">
              {visible.map((p) => (
                <li key={p.id}>
                  <button className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-slate-50" onClick={() => edit(p)}>
                    <span className="flex-1 font-semibold">{p.name}</span>
                    <span className="text-right tabular-nums">
                      <span className="block font-bold">
                        {formatPLN(p.price)}/{p.unit}
                      </span>
                      {settings?.vatPayer !== false && <span className="block text-sm text-slate-700">netto, VAT {rateLabel(p.vat)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Page>
      <Dialog open={form !== null} title={form?.id ? 'Edytuj pozycję' : 'Nowa pozycja cennika'} onClose={() => setForm(null)}>
        {form && (
          <>
            <TextField label="Nazwa *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={form.errors.name} autoFocus maxLength={200} />
            <div className="flex gap-2">
              <TextField className="mb-4 flex-1" label="Cena netto (zł) *" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} error={form.errors.price} />
              <div className="min-w-0 flex-1">
                <SelectField label="J.m." value={form.unit} onChange={(v) => setForm({ ...form, unit: v })} options={UNITS.map((u) => ({ value: u, label: u }))} />
              </div>
            </div>
            {settings?.vatPayer !== false && (
              <SelectField label="Stawka VAT" value={form.vat} onChange={(v) => setForm({ ...form, vat: v })} options={VAT_RATES.map((r) => ({ value: String(r), label: rateLabel(r) }))} />
            )}
            <div className="flex gap-3">
              {form.id && (
                <button className="btn-danger" aria-label="Usuń pozycję" onClick={() => remove(form.id!)}>
                  <Icon name="trash" />
                </button>
              )}
              <button className="btn-secondary flex-1" onClick={() => setForm(null)}>
                Anuluj
              </button>
              <button className="btn-primary flex-1" onClick={submit}>
                Zapisz
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
