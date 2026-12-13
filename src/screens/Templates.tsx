/** Szablony zleceń (np. „Wymiana baterii”): tytuł, opis, szacowany czas i pozycje do wyceny. */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import type { DocItem, JobTemplate } from '../db/types';
import { deleteTemplate, getSettings, restoreTemplate, saveTemplate } from '../db/repo';
import { EmptyState, Header, Loading, NotFound, Page } from '../components/Layout';
import { TextArea, TextField } from '../components/Field';
import { ItemsEditor } from '../components/ItemsEditor';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { navigate } from '../hooks/useRoute';
import { formatPLN } from '../lib/format';
import { parseDecimal } from '../lib/money';
import { docTotals } from '../lib/vat';
import { humanError } from '../lib/errors';

export function TemplatesList() {
  const templates = useLiveQuery(() => db.templates.orderBy('name').toArray());
  return (
    <>
      <Header
        title="Szablony zleceń"
        back="/ustawienia"
        actions={
          <a href="#/szablony/nowy" className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Dodaj szablon">
            <Icon name="plus" className="h-7 w-7" />
          </a>
        }
      />
      <Page>
        {!templates ? (
          <Loading />
        ) : templates.length === 0 ? (
          <EmptyState
            icon="briefcase"
            title="Brak szablonów"
            text="Szablon przyspiesza dodawanie powtarzalnych zleceń, np. „Wymiana baterii” z gotowymi pozycjami wyceny."
            action={
              <a className="btn-primary" href="#/szablony/nowy">
                Dodaj szablon
              </a>
            }
          />
        ) : (
          <ul className="card divide-y divide-slate-200 p-0">
            {templates.map((t) => (
              <li key={t.id}>
                <a href={`#/szablony/${t.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-slate-50">
                  <span className="flex-1">
                    <span className="block font-semibold">{t.name}</span>
                    <span className="block text-sm text-slate-700">
                      Pozycje: {t.items.length}
                      {t.estimatedHours !== null && <> · {String(t.estimatedHours).replace('.', ',')} h</>}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">{formatPLN(docTotals(t.items).net)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Page>
    </>
  );
}

export function TemplateForm({ id }: { id?: string }) {
  const toast = useToast();
  const settings = useLiveQuery(() => getSettings());
  const existing = useLiveQuery(async (): Promise<JobTemplate | null> => (id ? ((await db.templates.get(id)) ?? null) : null), [id]);
  const [form, setForm] = useState<{ name: string; description: string; hours: string; items: DocItem[] } | null>(id ? null : { name: '', description: '', hours: '', items: [] });
  const [errors, setErrors] = useState<{ name?: string; hours?: string }>({});

  useEffect(() => {
    if (id && existing && !form) {
      setForm({ name: existing.name, description: existing.description, hours: existing.estimatedHours?.toString().replace('.', ',') ?? '', items: existing.items });
    }
  }, [id, existing, form]);

  if (id && existing === null) return <NotFound what="Szablon" back="/szablony" />;
  if (!form || !settings) return <Loading />;

  async function submit() {
    if (!form) return;
    const e: typeof errors = {};
    if (form.name.trim().length < 3) e.name = 'Nazwa musi mieć co najmniej 3 znaki.';
    const hours = parseDecimal(form.hours);
    if (form.hours.trim() && (hours === null || hours < 0)) e.hours = 'Wpisz liczbę godzin, np. 2,5.';
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await saveTemplate({ name: form.name.trim(), description: form.description.trim(), estimatedHours: hours, items: form.items }, id);
      toast.show('Zapisano szablon.');
      navigate('/szablony', true);
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  async function remove() {
    if (!id) return;
    try {
      const t = await deleteTemplate(id);
      navigate('/szablony', true);
      toast.show('Usunięto szablon.', { undo: t ? () => restoreTemplate(t) : undefined });
    } catch (err) {
      toast.error(humanError(err));
    }
  }

  return (
    <>
      <Header
        title={id ? 'Edytuj szablon' : 'Nowy szablon'}
        back="/szablony"
        actions={
          id && (
            <button className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Usuń szablon" onClick={remove}>
              <Icon name="trash" />
            </button>
          )
        }
      />
      <Page>
        <div className="card">
          <TextField label="Nazwa szablonu (tytuł zlecenia) *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} placeholder="np. Wymiana baterii" autoFocus={!id} />
          <TextArea label="Opis / zakres prac" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <TextField label="Szacowane godziny" inputMode="decimal" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} error={errors.hours} />
          <ItemsEditor items={form.items} onChange={(items) => setForm({ ...form, items })} withVat={settings.vatPayer} defaultVat={settings.vatPayer ? settings.defaultVat : 'zw'} />
          <p className="mb-4 text-sm text-slate-700">Cena zlecenia utworzonego z szablonu = suma netto pozycji. Pozycje trafią też do wyceny.</p>
          <button className="btn-primary w-full text-lg" onClick={submit}>
            Zapisz szablon
          </button>
        </div>
      </Page>
    </>
  );
}
