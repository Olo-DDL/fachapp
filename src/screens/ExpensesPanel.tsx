/** Koszty materiałów i inne wydatki zlecenia, z opcjonalnym zdjęciem paragonu. */
import { useState } from 'react';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, type Expense, type ExpenseCategory } from '../db/types';
import { deleteExpense, restoreExpense, saveExpense } from '../db/repo';
import { formatDate, formatPLN } from '../lib/format';
import { moneyToInput, parseMoney, sum } from '../lib/money';
import { hasErrors, validateExpense, type Errors } from '../lib/validation';
import { compressImage } from '../lib/image';
import { humanError } from '../lib/errors';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { Dialog } from '../components/Dialog';
import { SelectField, TextField } from '../components/Field';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';

interface FormState {
  id?: string;
  name: string;
  amount: string;
  category: ExpenseCategory;
  date: string; // RRRR-MM-DD
  receipt: Blob | null;
  errors: Errors<string>;
}

function toDateInput(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function fromDateInput(v: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return Date.now();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime();
}

function ReceiptPreview({ blob, onRemove }: { blob: Blob; onRemove: () => void }) {
  const url = useBlobUrl(blob);
  return (
    <div className="mb-4 flex items-center gap-3">
      {url && <img src={url} alt="Paragon" className="h-20 w-20 rounded-lg object-cover" />}
      <button type="button" className="btn-secondary" onClick={onRemove}>
        Usuń zdjęcie
      </button>
    </div>
  );
}

function ReceiptViewer({ blob, onClose }: { blob: Blob | null; onClose: () => void }) {
  const url = useBlobUrl(blob);
  return (
    <Dialog open={blob !== null} title="Paragon" onClose={onClose}>
      {url && <img src={url} alt="Zdjęcie paragonu" className="mb-4 max-h-[70vh] w-full rounded-lg object-contain" />}
      <button className="btn-primary w-full" onClick={onClose}>
        Zamknij
      </button>
    </Dialog>
  );
}

export function ExpensesPanel({ jobId, expenses }: { jobId: string; expenses: Expense[] }) {
  const toast = useToast();
  const [form, setForm] = useState<FormState | null>(null);
  const [viewReceipt, setViewReceipt] = useState<Blob | null>(null);
  const [processing, setProcessing] = useState(false);

  const total = sum(expenses.map((e) => e.amount));
  const sorted = [...expenses].sort((a, b) => b.date - a.date);

  async function onReceipt(file: File | undefined) {
    if (!file || !form) return;
    setProcessing(true);
    try {
      const { blob } = await compressImage(file);
      setForm((f) => (f ? { ...f, receipt: blob } : f));
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się wczytać zdjęcia.'));
    } finally {
      setProcessing(false);
    }
  }

  async function submit() {
    if (!form) return;
    const errors = validateExpense(form);
    if (hasErrors(errors)) {
      setForm({ ...form, errors });
      return;
    }
    try {
      await saveExpense(
        {
          jobId,
          name: form.name.trim(),
          amount: parseMoney(form.amount)!,
          category: form.category,
          date: fromDateInput(form.date),
          receipt: form.receipt,
        },
        form.id,
      );
      toast.show(form.id ? 'Zapisano koszt.' : 'Dodano koszt.');
      setForm(null);
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się zapisać kosztu.'));
    }
  }

  async function remove(id: string) {
    try {
      const removed = await deleteExpense(id);
      setForm(null);
      toast.show('Usunięto koszt.', { undo: removed ? () => restoreExpense(removed) : undefined });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  return (
    <section aria-label="Koszty">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg font-bold">Razem: {formatPLN(total)}</h3>
        <button
          className="btn-primary"
          onClick={() => setForm({ name: '', amount: '', category: 'materialy', date: toDateInput(Date.now()), receipt: null, errors: {} })}
        >
          <Icon name="plus" /> Dodaj koszt
        </button>
      </div>

      {sorted.length === 0 ? (
        <p className="card text-slate-700">Brak kosztów. Dodaj materiały kupione do tego zlecenia.</p>
      ) : (
        <ul className="card divide-y divide-slate-200 p-0">
          {sorted.map((e) => (
            <li key={e.id} className="flex items-center">
              <button
                className="flex min-h-14 flex-1 items-center gap-3 px-4 py-2 text-left active:bg-slate-50"
                onClick={() =>
                  setForm({
                    id: e.id,
                    name: e.name,
                    amount: moneyToInput(e.amount),
                    category: e.category,
                    date: toDateInput(e.date),
                    receipt: e.receipt,
                    errors: {},
                  })
                }
              >
                <span className="flex-1">
                  <span className="block font-semibold">{e.name}</span>
                  <span className="block text-sm text-slate-700">
                    {EXPENSE_CATEGORY_LABELS[e.category]} · {formatDate(e.date)}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{formatPLN(e.amount)}</span>
              </button>
              {e.receipt && (
                <button className="btn-ghost min-w-12 px-2" aria-label={`Pokaż paragon: ${e.name}`} onClick={() => setViewReceipt(e.receipt)}>
                  <Icon name="receipt" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={form !== null} title={form?.id ? 'Edytuj koszt' : 'Nowy koszt'} onClose={() => setForm(null)}>
        {form && (
          <>
            <TextField label="Nazwa *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={form.errors.name} placeholder="np. Silikon sanitarny" maxLength={120} autoFocus />
            <TextField label="Kwota netto (zł) *" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} error={form.errors.amount} />
            <SelectField
              label="Kategoria"
              value={form.category}
              onChange={(v) => setForm({ ...form, category: v as ExpenseCategory })}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: EXPENSE_CATEGORY_LABELS[c] }))}
            />
            <TextField label="Data" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            {form.receipt ? (
              <ReceiptPreview blob={form.receipt} onRemove={() => setForm({ ...form, receipt: null })} />
            ) : (
              <label className="btn-secondary mb-4 w-full cursor-pointer">
                <Icon name="camera" /> {processing ? 'Przetwarzanie…' : 'Zdjęcie paragonu'}
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onReceipt(e.target.files?.[0])} />
              </label>
            )}
            <div className="flex gap-3">
              {form.id && (
                <button className="btn-danger" aria-label="Usuń koszt" onClick={() => remove(form.id!)}>
                  <Icon name="trash" />
                </button>
              )}
              <button className="btn-secondary flex-1" onClick={() => setForm(null)}>
                Anuluj
              </button>
              <button className="btn-primary flex-1" onClick={submit} disabled={processing}>
                Zapisz
              </button>
            </div>
          </>
        )}
      </Dialog>
      <ReceiptViewer blob={viewReceipt} onClose={() => setViewReceipt(null)} />
    </section>
  );
}
