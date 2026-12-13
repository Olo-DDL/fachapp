/** Dodawanie / edycja klienta, lista jego zleceń, usuwanie z potwierdzeniem i cofnięciem. */
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import type { Client, Job } from '../db/types';
import { deleteClient, restoreClient, saveClient } from '../db/repo';
import { Header, Loading, NotFound, Page } from '../components/Layout';
import { TextArea, TextField } from '../components/Field';
import { ConfirmDialog } from '../components/Dialog';
import { StatusChip } from '../components/Status';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { navigate } from '../hooks/useRoute';
import { hasErrors, validateClient, type Errors } from '../lib/validation';
import { humanError } from '../lib/errors';

interface FormState {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  nip: string;
}

export function ClientForm({ id }: { id?: string }) {
  const toast = useToast();
  const existing = useLiveQuery(async (): Promise<Client | null> => (id ? ((await db.clients.get(id)) ?? null) : null), [id]);
  const jobs = useLiveQuery(async (): Promise<Job[]> => (id ? db.jobs.where('clientId').equals(id).reverse().sortBy('updatedAt') : []), [id]);
  const [form, setForm] = useState<FormState | null>(id ? null : { name: '', phone: '', email: '', address: '', notes: '', nip: '' });
  const [errors, setErrors] = useState<Errors<string>>({});
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (id && existing && form === null) {
      setForm({ name: existing.name, phone: existing.phone, email: existing.email, address: existing.address, notes: existing.notes, nip: existing.nip ?? '' });
    }
  }, [id, existing, form]);

  if (id && existing === null) return <NotFound what="Klient" back="/klienci" />;
  if (!form) return <Loading />;

  const set = (k: keyof FormState, v: string) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const errs = validateClient(form);
    setErrors(errs);
    if (hasErrors(errs)) {
      toast.error('Popraw zaznaczone pola.');
      return;
    }
    setSaving(true);
    try {
      await saveClient(
        { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), address: form.address.trim(), notes: form.notes.trim(), nip: form.nip.trim() },
        id,
      );
      toast.show(id ? 'Zapisano klienta.' : 'Dodano klienta.');
      navigate('/klienci', true);
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się zapisać klienta.'));
      setSaving(false);
    }
  }

  async function doDelete() {
    setConfirm(false);
    if (!id) return;
    try {
      const snap = await deleteClient(id);
      navigate('/klienci', true);
      toast.show('Usunięto klienta.', { undo: snap ? () => restoreClient(snap) : undefined });
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się usunąć klienta.'));
    }
  }

  return (
    <>
      <Header
        title={id ? 'Edytuj klienta' : 'Nowy klient'}
        back="/klienci"
        actions={
          id && (
            <button className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Usuń klienta" onClick={() => setConfirm(true)}>
              <Icon name="trash" />
            </button>
          )
        }
      />
      <Page>
        <form onSubmit={submit} noValidate className="card mb-4">
          <TextField label="Imię i nazwisko / firma *" value={form.name} onChange={(e) => set('name', e.target.value)} error={errors.name} autoFocus={!id} maxLength={120} autoComplete="name" />
          <TextField label="Telefon" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} autoComplete="tel" />
          <TextField label="E-mail" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} error={errors.email} autoComplete="email" />
          <TextField label="Adres" value={form.address} onChange={(e) => set('address', e.target.value)} autoComplete="street-address" />
          <TextField label="NIP (dla firm – na fakturze)" inputMode="numeric" value={form.nip} onChange={(e) => set('nip', e.target.value)} />
          <TextArea label="Notatki" value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="np. kod do domofonu, pies na posesji…" />
          <button type="submit" className="btn-primary w-full text-lg" disabled={saving}>
            {saving ? 'Zapisywanie…' : id ? 'Zapisz' : 'Dodaj klienta'}
          </button>
        </form>

        {id && (
          <section aria-label="Zlecenia klienta">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-lg font-bold">Zlecenia ({jobs?.length ?? 0})</h2>
              <a className="btn-ghost text-brand-700" href={`#/zlecenia/nowe?klient=${encodeURIComponent(id)}`}>
                <Icon name="plus" /> Nowe zlecenie
              </a>
            </div>
            {jobs && jobs.length > 0 ? (
              <ul className="card divide-y divide-slate-200 p-0">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <a href={`#/zlecenia/${j.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-slate-50">
                      <span className="flex-1 font-semibold">{j.title}</span>
                      <StatusChip status={j.status} />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card text-slate-700">Ten klient nie ma jeszcze zleceń.</p>
            )}
          </section>
        )}
      </Page>
      <ConfirmDialog
        open={confirm}
        title="Usunąć klienta?"
        message={`Zlecenia klienta (${jobs?.length ?? 0}) zostaną, ale bez przypisanego klienta. Przez chwilę możesz to cofnąć.`}
        confirmLabel="Usuń"
        danger
        onConfirm={doDelete}
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}
