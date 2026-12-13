/** Profil firmy, stawka, VAT, numeracja, kopia zapasowa JSON, usuwanie wszystkich danych. */
import { useEffect, useRef, useState } from 'react';
import { getSettings, saveSettings, wipeAll } from '../db/repo';
import { exportBackup, importBackup, validateBackup } from '../db/backup';
import type { Settings as SettingsT } from '../db/types';
import { BottomNav, Header, Loading, Page } from '../components/Layout';
import { TextField } from '../components/Field';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { moneyToInput, parseMoney } from '../lib/money';
import { humanError } from '../lib/errors';

interface FormState {
  companyName: string;
  ownerName: string;
  nip: string;
  phone: string;
  email: string;
  address: string;
  hourlyRate: string;
  defaultVat: string;
  numberFormat: string;
}

function toForm(s: SettingsT): FormState {
  return {
    companyName: s.companyName,
    ownerName: s.ownerName,
    nip: s.nip,
    phone: s.phone,
    email: s.email,
    address: s.address,
    hourlyRate: moneyToInput(s.hourlyRate),
    defaultVat: String(s.defaultVat),
    numberFormat: s.numberFormat,
  };
}

export function Settings({ path }: { path: string }) {
  const toast = useToast();
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [pendingImport, setPendingImport] = useState<unknown>(null);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeText, setWipeText] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => getSettings().then((s) => setForm(toForm(s))).catch((e) => toast.error(humanError(e)));

  useEffect(() => {
    void load();
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
    navigator.storage
      ?.estimate?.()
      .then((est) => {
        if (est.usage !== undefined) setUsage(`${(est.usage / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!form) {
    return (
      <>
        <Header title="Ustawienia" />
        <Loading />
        <BottomNav path={path} />
      </>
    );
  }

  const set = (k: keyof FormState, v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const errs: typeof errors = {};
    const rate = parseMoney(form.hourlyRate);
    if (rate === null || rate < 0) errs.hourlyRate = 'Wpisz stawkę, np. 120 lub 99,50.';
    const vat = Number(form.defaultVat);
    if (!Number.isInteger(vat) || vat < 0 || vat > 100) errs.defaultVat = 'Wpisz liczbę całkowitą 0–100.';
    if (!form.numberFormat.includes('{NR}')) errs.numberFormat = 'Format musi zawierać {NR}.';
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error('Popraw zaznaczone pola.');
      return;
    }
    try {
      await saveSettings({
        companyName: form.companyName.trim(),
        ownerName: form.ownerName.trim(),
        nip: form.nip.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        hourlyRate: rate!,
        defaultVat: vat,
        numberFormat: form.numberFormat.trim(),
      });
      toast.show('Zapisano ustawienia.');
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się zapisać ustawień.'));
    }
  }

  async function doExport() {
    try {
      const data = await exportBackup();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const name = `fachapp-kopia-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([blob], name, { type: 'application/json' });
      // Na Androidzie: systemowe „Udostępnij” (Dysk, e-mail…). Inaczej: pobranie pliku.
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Kopia FachApp' });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.show('Zapisano kopię w Pobranych.');
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się utworzyć kopii.'));
    }
  }

  async function onImportFile(file: File | undefined) {
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      validateBackup(raw);
      setPendingImport(raw);
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się odczytać pliku kopii.'));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function doImport() {
    const raw = pendingImport;
    setPendingImport(null);
    try {
      const s = await importBackup(raw);
      await load();
      toast.show(`Wczytano: ${s.jobs} zleceń, ${s.clients} klientów, ${s.photos} zdjęć.`);
    } catch (err) {
      toast.error(humanError(err, 'Import nie powiódł się. Dane nie zostały zmienione.'));
    }
  }

  async function doWipe() {
    setWipeOpen(false);
    setWipeText('');
    try {
      await wipeAll();
      await load();
      toast.show('Usunięto wszystkie dane.');
    } catch (err) {
      toast.error(humanError(err, 'Nie udało się usunąć danych.'));
    }
  }

  async function askPersist() {
    try {
      const ok = await navigator.storage?.persist?.();
      setPersisted(!!ok);
      toast.show(ok ? 'Dane są chronione przed automatycznym czyszczeniem.' : 'Przeglądarka nie zgodziła się. Zainstaluj aplikację na ekranie głównym.');
    } catch {
      toast.error('Ta przeglądarka nie obsługuje trwałego zapisu.');
    }
  }

  return (
    <>
      <Header title="Ustawienia" />
      <Page>
        <form onSubmit={submit} noValidate className="card mb-4">
          <h2 className="mb-3 text-lg font-bold">Profil firmy</h2>
          <TextField label="Nazwa firmy" value={form.companyName} onChange={(e) => set('companyName', e.target.value)} autoComplete="organization" />
          <TextField label="Imię i nazwisko" value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} autoComplete="name" />
          <TextField label="NIP" inputMode="numeric" value={form.nip} onChange={(e) => set('nip', e.target.value)} />
          <TextField label="Telefon" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" />
          <TextField label="E-mail" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
          <TextField label="Adres" value={form.address} onChange={(e) => set('address', e.target.value)} autoComplete="street-address" />

          <h2 className="mt-2 mb-3 text-lg font-bold">Rozliczenia</h2>
          <TextField label="Stawka godzinowa netto (zł)" inputMode="decimal" value={form.hourlyRate} onChange={(e) => set('hourlyRate', e.target.value)} error={errors.hourlyRate} hint="Używana, gdy zlecenie nie ma ustalonej ceny." />
          <TextField label="Domyślny VAT (%)" inputMode="numeric" value={form.defaultVat} onChange={(e) => set('defaultVat', e.target.value)} error={errors.defaultVat} hint="Wykorzystywany w wycenach i fakturach (Etap 2)." />
          <TextField label="Format numeracji dokumentów" value={form.numberFormat} onChange={(e) => set('numberFormat', e.target.value)} error={errors.numberFormat} hint="{NR}, {MM}, {RRRR} – wykorzystywany od Etapu 2." />
          <button type="submit" className="btn-primary w-full">
            Zapisz ustawienia
          </button>
        </form>

        <section className="card mb-4" aria-labelledby="backup-h">
          <h2 id="backup-h" className="mb-2 text-lg font-bold">
            Kopia zapasowa
          </h2>
          <p className="mb-3 text-slate-800">Dane są tylko w tym telefonie. Rób kopię regularnie, np. raz w tygodniu, i zapisuj ją na Dysku Google lub w mailu.</p>
          <div className="flex flex-col gap-3">
            <button className="btn-primary" onClick={doExport}>
              <Icon name="download" /> Eksportuj kopię (JSON)
            </button>
            <label className="btn-secondary cursor-pointer">
              <Icon name="upload" /> Wczytaj kopię z pliku
              <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => onImportFile(e.target.files?.[0])} />
            </label>
          </div>
          <p className="mt-3 text-sm text-slate-700">
            Zajęte miejsce: {usage ?? 'nieznane'} · Ochrona danych:{' '}
            {persisted === null ? 'nieznana' : persisted ? 'włączona' : (
              <button className="font-semibold text-brand-700 underline" onClick={askPersist}>
                wyłączona – włącz
              </button>
            )}
          </p>
        </section>

        <section className="card mb-4 border-2 border-red-200" aria-labelledby="danger-h">
          <h2 id="danger-h" className="mb-2 text-lg font-bold text-red-800">
            Usuń wszystkie dane
          </h2>
          <p className="mb-3 text-slate-800">Trwale usuwa klientów, zlecenia, czas, koszty, zdjęcia i ustawienia z tego telefonu (RODO). Tej operacji nie da się cofnąć.</p>
          <button className="btn-danger w-full" onClick={() => setWipeOpen(true)}>
            <Icon name="trash" /> Usuń wszystko
          </button>
        </section>

        <p className="text-center text-sm text-slate-700">FachApp {__APP_VERSION__} · działa offline</p>
      </Page>

      <ConfirmDialog
        open={pendingImport !== null}
        title="Zastąpić dane?"
        message="Wczytanie kopii zastąpi WSZYSTKIE obecne dane w telefonie. Najpierw wyeksportuj bieżącą kopię, jeśli chcesz ją zachować."
        confirmLabel="Wczytaj"
        danger
        onConfirm={doImport}
        onCancel={() => setPendingImport(null)}
      />
      <Dialog open={wipeOpen} title="Usunąć wszystko?" onClose={() => setWipeOpen(false)}>
        <p className="mb-3">
          Wpisz <strong>USUŃ</strong>, aby potwierdzić. Tego nie da się cofnąć.
        </p>
        <TextField label="Potwierdzenie" value={wipeText} onChange={(e) => setWipeText(e.target.value)} autoComplete="off" />
        <div className="flex gap-3">
          <button className="btn-secondary flex-1" onClick={() => setWipeOpen(false)}>
            Anuluj
          </button>
          <button className="btn-danger flex-1" disabled={wipeText.trim().toUpperCase() !== 'USUŃ'} onClick={doWipe}>
            Usuń
          </button>
        </div>
      </Dialog>
      <BottomNav path={path} />
    </>
  );
}
