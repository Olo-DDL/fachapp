/** Dodawanie i edycja zlecenia z walidacją. */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { JOB_STATUSES, STATUS_LABELS, type DocItem, type Job, type JobStatus } from '../db/types';
import { saveClient, saveJob } from '../db/repo';
import { Header, Loading, NotFound, Page } from '../components/Layout';
import { SelectField, TextArea, TextField } from '../components/Field';
import { Icon } from '../components/Icon';
import { Dialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { navigate } from '../hooks/useRoute';
import { hasErrors, validateClient, validateJob, type Errors } from '../lib/validation';
import { moneyToInput, parseDecimal, parseMoney } from '../lib/money';
import { docTotals } from '../lib/vat';
import { fromDateTimeLocal, toDateTimeLocal } from '../lib/time';
import { humanError } from '../lib/errors';

interface FormState {
  title: string;
  description: string;
  clientId: string;
  address: string;
  lat: string;
  lng: string;
  status: JobStatus;
  scheduledAt: string;
  price: string;
  estimatedHours: string;
  items: DocItem[];
}

const EMPTY: FormState = {
  title: '',
  description: '',
  clientId: '',
  address: '',
  lat: '',
  lng: '',
  status: 'nowe',
  scheduledAt: '',
  price: '',
  estimatedHours: '',
  items: [],
};

export function JobForm({ id, presetClientId, presetDate }: { id?: string; presetClientId?: string | null; presetDate?: number | null }) {
  const toast = useToast();
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray());
  const templates = useLiveQuery(() => db.templates.orderBy('name').toArray());
  const existing = useLiveQuery(async (): Promise<Job | null> => (id ? ((await db.jobs.get(id)) ?? null) : null), [id]);
  const [form, setForm] = useState<FormState | null>(
    id ? null : { ...EMPTY, clientId: presetClientId ?? '', scheduledAt: presetDate ? toDateTimeLocal(presetDate) : '' },
  );
  const [errors, setErrors] = useState<Errors<string>>({});
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [quick, setQuick] = useState<{ name: string; phone: string; errors: Errors<string> } | null>(null);

  // Wypełnij formularz danymi edytowanego zlecenia (jednorazowo).
  useEffect(() => {
    if (id && existing && form === null) {
      setForm({
        title: existing.title,
        description: existing.description,
        clientId: existing.clientId ?? '',
        address: existing.address,
        lat: existing.lat?.toString() ?? '',
        lng: existing.lng?.toString() ?? '',
        status: existing.status,
        scheduledAt: existing.scheduledAt ? toDateTimeLocal(existing.scheduledAt) : '',
        price: moneyToInput(existing.price),
        estimatedHours: existing.estimatedHours?.toString().replace('.', ',') ?? '',
        items: existing.items ?? [],
      });
    }
  }, [id, existing, form]);

  if (id && existing === null) return <NotFound what="Zlecenie" back="/zlecenia" />;
  if (!form || !clients) return <Loading />;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    // Po poprawieniu pola chowamy jego błąd (pełna walidacja ponownie przy zapisie).
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined, ...(k === 'lng' || k === 'lat' ? { lat: undefined, lng: undefined } : {}) }));
  };

  function fillClientAddress() {
    const c = clients?.find((x) => x.id === form?.clientId);
    if (c?.address) set('address', c.address);
  }

  async function addQuickClient() {
    if (!quick) return;
    const errs = validateClient({ name: quick.name, phone: quick.phone, email: '' });
    if (hasErrors(errs)) {
      setQuick({ ...quick, errors: errs });
      return;
    }
    try {
      const cid = await saveClient({ name: quick.name.trim(), phone: quick.phone.trim(), email: '', address: '', notes: '' });
      set('clientId', cid);
      setQuick(null);
      toast.show('Dodano klienta.');
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się dodać klienta.'));
    }
  }

  function locate() {
    if (!('geolocation' in navigator)) {
      toast.error('Ten telefon nie udostępnia lokalizacji.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        set('lat', pos.coords.latitude.toFixed(6));
        set('lng', pos.coords.longitude.toFixed(6));
        toast.show('Zapisano bieżącą lokalizację.');
      },
      (err) => {
        setLocating(false);
        toast.error(
          err.code === err.PERMISSION_DENIED ? 'Brak zgody na lokalizację. Włącz ją w ustawieniach.' : 'Nie udało się ustalić lokalizacji.',
        );
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const errs = validateJob(form);
    setErrors(errs);
    if (hasErrors(errs)) {
      toast.error('Popraw zaznaczone pola.');
      return;
    }
    setSaving(true);
    try {
      const savedId = await saveJob(
        {
          title: form.title.trim(),
          description: form.description.trim(),
          clientId: form.clientId || null,
          address: form.address.trim(),
          lat: parseDecimal(form.lat),
          lng: parseDecimal(form.lng),
          status: form.status,
          scheduledAt: fromDateTimeLocal(form.scheduledAt),
          price: parseMoney(form.price),
          estimatedHours: parseDecimal(form.estimatedHours),
          items: form.items,
        },
        id,
      );
      toast.show(id ? 'Zapisano zmiany.' : 'Dodano zlecenie.');
      navigate(`/zlecenia/${savedId}`, true);
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się zapisać zlecenia.'));
      setSaving(false);
    }
  }

  return (
    <>
      <Header title={id ? 'Edytuj zlecenie' : 'Nowe zlecenie'} back={id ? `/zlecenia/${id}` : '/zlecenia'} />
      <Page>
        <form onSubmit={submit} noValidate className="card">
          {!id && templates && templates.length > 0 && (
            <div className="mb-4 rounded-xl bg-brand-100 p-3">
              <label htmlFor="tpl" className="label">
                Zacznij od szablonu
              </label>
              <select
                id="tpl"
                className="input"
                defaultValue=""
                onChange={(e) => {
                  const t = templates.find((x) => x.id === e.target.value);
                  if (!t) return;
                  setForm((f) =>
                    f
                      ? {
                          ...f,
                          title: t.name,
                          description: t.description,
                          estimatedHours: t.estimatedHours?.toString().replace('.', ',') ?? '',
                          price: t.items.length ? moneyToInput(docTotals(t.items).net) : f.price,
                          items: t.items,
                        }
                      : f,
                  );
                  toast.show(`Wypełniono z szablonu „${t.name}”.`);
                }}
              >
                <option value="">— wybierz szablon —</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <TextField label="Tytuł *" value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} placeholder="np. Wymiana baterii w łazience" autoFocus={!id} maxLength={120} />

          <SelectField
            label="Klient"
            value={form.clientId}
            onChange={(v) => set('clientId', v)}
            options={[{ value: '', label: '— bez klienta —' }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
          />
          <button type="button" className="btn-ghost -mt-2 mb-2 px-2 text-brand-700 underline" onClick={() => setQuick({ name: '', phone: '', errors: {} })}>
            + Nowy klient
          </button>

          <TextArea label="Opis" value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Zakres prac, uwagi…" />

          <TextField label="Adres" value={form.address} onChange={(e) => set('address', e.target.value)} autoComplete="street-address" />
          {form.clientId && (
            <button type="button" className="btn-ghost -mt-2 mb-2 px-2 text-sm" onClick={fillClientAddress}>
              Użyj adresu klienta
            </button>
          )}

          <fieldset className="mb-4">
            <legend className="label">Współrzędne (opcjonalnie)</legend>
            <div className="flex gap-2">
              <TextField className="flex-1" label="Szerokość" inputMode="decimal" value={form.lat} onChange={(e) => set('lat', e.target.value)} error={errors.lat} />
              <TextField className="flex-1" label="Długość" inputMode="decimal" value={form.lng} onChange={(e) => set('lng', e.target.value)} error={errors.lng} />
            </div>
            <button type="button" className="btn-secondary mt-2 w-full" onClick={locate} disabled={locating}>
              <Icon name="location" /> {locating ? 'Ustalam…' : 'Jestem na miejscu – pobierz lokalizację'}
            </button>
          </fieldset>

          <SelectField label="Status" value={form.status} onChange={(v) => set('status', v as JobStatus)} options={JOB_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />

          <TextField label="Termin" type="datetime-local" value={form.scheduledAt} onChange={(e) => set('scheduledAt', e.target.value)} />

          <div className="flex gap-2">
            <TextField
              className="mb-4 flex-1"
              label="Cena netto (zł)"
              inputMode="decimal"
              value={form.price}
              onChange={(e) => set('price', e.target.value)}
              error={errors.price}
              hint="Puste = godziny × stawka"
            />
            <TextField
              className="mb-4 flex-1"
              label="Szac. godziny"
              inputMode="decimal"
              value={form.estimatedHours}
              onChange={(e) => set('estimatedHours', e.target.value)}
              error={errors.estimatedHours}
            />
          </div>

          <button type="submit" className="btn-primary w-full text-lg" disabled={saving}>
            {saving ? 'Zapisywanie…' : id ? 'Zapisz zmiany' : 'Dodaj zlecenie'}
          </button>
        </form>
      </Page>
      <Dialog open={quick !== null} title="Nowy klient" onClose={() => setQuick(null)}>
        {quick && (
          <>
            <TextField label="Imię i nazwisko / firma *" value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} error={quick.errors.name} autoFocus />
            <TextField label="Telefon" type="tel" value={quick.phone} onChange={(e) => setQuick({ ...quick, phone: e.target.value })} error={quick.errors.phone} />
            <p className="mb-4 text-sm text-slate-700">Pozostałe dane uzupełnisz później w zakładce Klienci.</p>
            <div className="flex gap-3">
              <button type="button" className="btn-secondary flex-1" onClick={() => setQuick(null)}>
                Anuluj
              </button>
              <button type="button" className="btn-primary flex-1" onClick={addQuickClient}>
                Dodaj
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
