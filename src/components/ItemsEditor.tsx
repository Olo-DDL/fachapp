/**
 * Edytor pozycji (wyceny, faktury, szablonu): dodawanie z cennika lub ręcznie, edycja ilości / ceny / VAT, usuwanie.
 */
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { UNITS, VAT_RATES, type DocItem, type VatRate } from '../db/types';
import { docTotals, itemNet, rateLabel } from '../lib/vat';
import { formatPLN } from '../lib/format';
import { moneyToInput, parseDecimal, parseMoney } from '../lib/money';
import { Dialog } from './Dialog';
import { SelectField, TextField } from './Field';
import { Icon } from './Icon';

interface EditState {
  index: number | null; // null = nowa pozycja
  name: string;
  qty: string;
  unit: string;
  price: string;
  vat: string;
  errors: Partial<Record<'name' | 'qty' | 'price', string>>;
}

export function vatToString(v: VatRate): string {
  return String(v);
}
export function vatFromString(s: string): VatRate {
  return s === 'zw' ? 'zw' : Number(s);
}

export function ItemsEditor({
  items,
  onChange,
  withVat,
  defaultVat,
}: {
  items: DocItem[];
  onChange: (items: DocItem[]) => void;
  /** false = dokument bez VAT (rachunek): stawka ukryta i ustawiana na „zw”. */
  withVat: boolean;
  defaultVat: VatRate;
}) {
  const priceList = useLiveQuery(() => db.priceItems.orderBy('name').toArray());
  const [edit, setEdit] = useState<EditState | null>(null);
  const [picker, setPicker] = useState(false);
  const [pickQuery, setPickQuery] = useState('');

  const totals = docTotals(items);

  function openNew() {
    setEdit({ index: null, name: '', qty: '1', unit: 'usł.', price: '', vat: vatToString(withVat ? defaultVat : 'zw'), errors: {} });
  }

  function save() {
    if (!edit) return;
    const qty = parseDecimal(edit.qty);
    const price = parseMoney(edit.price);
    const errors: EditState['errors'] = {};
    if (edit.name.trim().length < 2) errors.name = 'Podaj nazwę (min. 2 znaki).';
    if (qty === null || qty <= 0 || qty > 100000) errors.qty = 'Podaj ilość większą od zera.';
    if (price === null || price < 0) errors.price = 'Podaj cenę, np. 150 lub 49,99.';
    if (Object.keys(errors).length) {
      setEdit({ ...edit, errors });
      return;
    }
    const item: DocItem = { name: edit.name.trim(), qty: qty!, unit: edit.unit, unitPrice: price!, vat: withVat ? vatFromString(edit.vat) : 'zw' };
    const next = [...items];
    if (edit.index === null) next.push(item);
    else next[edit.index] = item;
    onChange(next);
    setEdit(null);
  }

  const filtered = (priceList ?? []).filter((p) => p.name.toLocaleLowerCase('pl').includes(pickQuery.trim().toLocaleLowerCase('pl')));

  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">Pozycje ({items.length})</h3>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary px-3 text-sm" onClick={() => setPicker(true)}>
            Z cennika
          </button>
          <button type="button" className="btn-primary px-3 text-sm" onClick={openNew}>
            <Icon name="plus" className="h-5 w-5" /> Pozycja
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl bg-slate-100 p-3 text-slate-700">Brak pozycji. Dodaj usługę lub materiał.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border-2 border-slate-200">
          {items.map((it, i) => (
            <li key={i} className="flex items-center">
              <button
                type="button"
                className="flex min-h-14 flex-1 items-center gap-2 px-3 py-2 text-left active:bg-slate-50"
                onClick={() =>
                  setEdit({ index: i, name: it.name, qty: String(it.qty).replace('.', ','), unit: it.unit, price: moneyToInput(it.unitPrice), vat: vatToString(it.vat), errors: {} })
                }
              >
                <span className="flex-1">
                  <span className="block font-semibold">{it.name}</span>
                  <span className="block text-sm text-slate-700">
                    {String(it.qty).replace('.', ',')} {it.unit} × {formatPLN(it.unitPrice)}
                    {withVat && <> · VAT {rateLabel(it.vat)}</>}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{formatPLN(itemNet(it))}</span>
              </button>
              <button type="button" className="btn-ghost min-w-12 px-2" aria-label={`Usuń pozycję: ${it.name}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>
                <Icon name="close" className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <dl className="mt-2 grid grid-cols-3 gap-2 text-right">
          <div>
            <dt className="text-sm text-slate-700">Netto</dt>
            <dd className="font-bold">{formatPLN(totals.net)}</dd>
          </div>
          {withVat && (
            <div>
              <dt className="text-sm text-slate-700">VAT</dt>
              <dd className="font-bold">{formatPLN(totals.vat)}</dd>
            </div>
          )}
          <div className={withVat ? '' : 'col-start-3'}>
            <dt className="text-sm text-slate-700">{withVat ? 'Brutto' : 'Razem'}</dt>
            <dd className="text-lg font-bold">{formatPLN(withVat ? totals.gross : totals.net)}</dd>
          </div>
        </dl>
      )}

      <Dialog open={edit !== null} title={edit?.index === null ? 'Nowa pozycja' : 'Edytuj pozycję'} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <TextField label="Nazwa *" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={edit.errors.name} maxLength={200} autoFocus />
            <div className="flex gap-2">
              <TextField className="mb-4 flex-1" label="Ilość *" inputMode="decimal" value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: e.target.value })} error={edit.errors.qty} />
              <div className="min-w-0 flex-1">
                <SelectField label="J.m." value={edit.unit} onChange={(v) => setEdit({ ...edit, unit: v })} options={UNITS.map((u) => ({ value: u, label: u }))} />
              </div>
            </div>
            <div className="flex gap-2">
              <TextField className="mb-4 flex-1" label="Cena netto (zł) *" inputMode="decimal" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} error={edit.errors.price} />
              {withVat && (
                <div className="min-w-0 flex-1">
                  <SelectField label="VAT" value={edit.vat} onChange={(v) => setEdit({ ...edit, vat: v })} options={VAT_RATES.map((r) => ({ value: String(r), label: rateLabel(r) }))} />
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button type="button" className="btn-secondary flex-1" onClick={() => setEdit(null)}>
                Anuluj
              </button>
              <button type="button" className="btn-primary flex-1" onClick={save}>
                Zapisz
              </button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog open={picker} title="Wybierz z cennika" onClose={() => setPicker(false)}>
        {!priceList || priceList.length === 0 ? (
          <div className="mb-4">
            <p className="mb-3 text-slate-800">Cennik jest pusty.</p>
            <a className="btn-secondary w-full" href="#/cennik">
              Przejdź do cennika
            </a>
          </div>
        ) : (
          <>
            <TextField label="Szukaj" type="search" value={pickQuery} onChange={(e) => setPickQuery(e.target.value)} />
            <ul className="mb-4 max-h-[50vh] divide-y divide-slate-200 overflow-y-auto rounded-xl border-2 border-slate-200">
              {filtered.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="flex min-h-14 w-full items-center gap-2 px-3 py-2 text-left active:bg-slate-50"
                    onClick={() => {
                      onChange([...items, { name: p.name, qty: 1, unit: p.unit, unitPrice: p.price, vat: withVat ? p.vat : 'zw' }]);
                      setPicker(false);
                      setPickQuery('');
                    }}
                  >
                    <span className="flex-1 font-semibold">{p.name}</span>
                    <span className="tabular-nums">
                      {formatPLN(p.price)}/{p.unit}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <button type="button" className="btn-secondary w-full" onClick={() => setPicker(false)}>
          Zamknij
        </button>
      </Dialog>
    </div>
  );
}
