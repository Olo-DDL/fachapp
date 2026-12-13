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
import { isValidFormat } from '../lib/numbering';
import { prepareLogo } from '../lib/image';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { SelectField } from '../components/Field';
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
  vatPayer: boolean;
  vatExemptionNote: string;
  bankAccount: string;
  paymentDays: string;
  quoteNumberFormat: string;
  numberReset: SettingsT['numberReset'];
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
    vatPayer: s.vatPayer,
    vatExemptionNote: s.vatExemptionNote,
    bankAccount: s.bankAccount,
    paymentDays: String(s.paymentDays),
    quoteNumberFormat: s.quoteNumberFormat,
    numberReset: s.numberReset,
  };
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="mb-4 flex min-h-12 cursor-pointer items-center gap-3">
      <span className="flex-1">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-slate-700">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="h-7 w-12 shrink-0 cursor-pointer accent-brand-700" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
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
  const [appearance, setAppearance] = useState<Pick<SettingsT, 'theme' | 'highContrast' | 'reminders' | 'logo'> | null>(null);
  const logoUrl = useBlobUrl(appearance?.logo);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () =>
    getSettings()
      .then((s) => {
        setForm(toForm(s));
        setAppearance({ theme: s.theme, highContrast: s.highContrast, reminders: s.reminders, logo: s.logo });
      })
      .catch((e) => toast.error(humanError(e)));

  /** Wygląd, przypomnienia i logo zapisują się od razu (bez przycisku „Zapisz”). */
  async function saveNow(patch: Partial<Pick<SettingsT, 'theme' | 'highContrast' | 'reminders' | 'logo'>>) {
    const prev = appearance;
    setAppearance((a) => (a ? { ...a, ...patch } : a)); // od razu na ekranie
    try {
      await saveSettings(patch);
    } catch (e) {
      setAppearance(prev);
      toast.error(humanError(e));
    }
  }

  async function toggleReminders(on: boolean) {
    await saveNow({ reminders: on });
    if (on && 'Notification' in window && Notification.permission === 'default') {
      const p = await Notification.requestPermission().catch(() => 'denied');
      toast.show(p === 'granted' ? 'Powiadomienia włączone.' : 'Bez zgody na powiadomienia przypomnienia będą tylko na liście zleceń.');
    }
  }

  async function onLogo(file: File | undefined) {
    if (!file) return;
    try {
      await saveNow({ logo: await prepareLogo(file) });
      toast.show('Zapisano logo.');
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się wczytać logo.'));
    }
  }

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

  if (!form || !appearance) {
    return (
      <>
        <Header title="Ustawienia" />
        <Loading />
        <BottomNav path={path} />
      </>
    );
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const errs: typeof errors = {};
    const rate = parseMoney(form.hourlyRate);
    if (rate === null || rate < 0) errs.hourlyRate = 'Wpisz stawkę, np. 120 lub 99,50.';
    const vat = Number(form.defaultVat);
    if (!Number.isInteger(vat) || vat < 0 || vat > 100) errs.defaultVat = 'Wpisz liczbę całkowitą 0–100.';
    if (!isValidFormat(form.numberFormat)) errs.numberFormat = 'Format musi zawierać {NR} lub {NR3}.';
    if (!isValidFormat(form.quoteNumberFormat)) errs.quoteNumberFormat = 'Format musi zawierać {NR} lub {NR3}.';
    const days = Number(form.paymentDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) errs.paymentDays = 'Podaj liczbę dni 0–365.';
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
        vatPayer: form.vatPayer,
        vatExemptionNote: form.vatExemptionNote.trim(),
        bankAccount: form.bankAccount.trim(),
        paymentDays: days,
        quoteNumberFormat: form.quoteNumberFormat.trim(),
        numberReset: form.numberReset,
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

          <TextField label="Numer konta (na fakturach)" inputMode="numeric" value={form.bankAccount} onChange={(e) => set('bankAccount', e.target.value)} />
          <div className="mb-4 flex items-center gap-3">
            {logoUrl ? <img src={logoUrl} alt="Logo firmy" className="h-16 w-16 rounded-lg border-2 border-slate-200 bg-[#fff] object-contain" /> : <span className="flex h-16 w-16 items-center justify-center rounded-lg bg-slate-200 text-sm">brak logo</span>}
            <label className="btn-secondary flex-1 cursor-pointer">
              {appearance.logo ? 'Zmień logo' : 'Dodaj logo'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onLogo(e.target.files?.[0])} />
            </label>
            {appearance.logo && (
              <button type="button" className="btn-ghost min-w-12 px-2" aria-label="Usuń logo" onClick={() => saveNow({ logo: null })}>
                <Icon name="trash" />
              </button>
            )}
          </div>

          <h2 className="mt-2 mb-3 text-lg font-bold">Rozliczenia</h2>
          <TextField label="Stawka godzinowa netto (zł)" inputMode="decimal" value={form.hourlyRate} onChange={(e) => set('hourlyRate', e.target.value)} error={errors.hourlyRate} hint="Używana, gdy zlecenie nie ma ustalonej ceny." />
          <Toggle
            label="Jestem płatnikiem VAT"
            checked={form.vatPayer}
            onChange={(v) => set('vatPayer', v)}
            hint={form.vatPayer ? 'Wystawiasz faktury VAT, wyceny z kwotą brutto.' : 'Wystawiasz rachunki bez VAT.'}
          />
          {form.vatPayer ? (
            <TextField label="Domyślny VAT (%)" inputMode="numeric" value={form.defaultVat} onChange={(e) => set('defaultVat', e.target.value)} error={errors.defaultVat} hint="Usługi remontowe w budynkach mieszkalnych: zwykle 8%." />
          ) : (
            <TextField label="Podstawa zwolnienia z VAT (na rachunku)" value={form.vatExemptionNote} onChange={(e) => set('vatExemptionNote', e.target.value)} />
          )}
          <TextField label="Termin płatności (dni)" inputMode="numeric" value={form.paymentDays} onChange={(e) => set('paymentDays', e.target.value)} error={errors.paymentDays} />
          <TextField label="Numeracja faktur / rachunków" value={form.numberFormat} onChange={(e) => set('numberFormat', e.target.value)} error={errors.numberFormat} hint="{NR} lub {NR3} (001), {MM}, {RRRR}, {RR}" />
          <SelectField
            label="Numeracja zaczyna się od 1"
            value={form.numberReset}
            onChange={(v) => set('numberReset', v as SettingsT['numberReset'])}
            options={[
              { value: 'miesiac', label: 'co miesiąc' },
              { value: 'rok', label: 'co rok' },
            ]}
          />
          <TextField label="Numeracja wycen (od 1 co rok)" value={form.quoteNumberFormat} onChange={(e) => set('quoteNumberFormat', e.target.value)} error={errors.quoteNumberFormat} />
          <button type="submit" className="btn-primary w-full">
            Zapisz ustawienia
          </button>
        </form>

        <section className="card mb-4" aria-labelledby="lists-h">
          <h2 id="lists-h" className="mb-3 text-lg font-bold">
            Cennik i szablony
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <a className="btn-secondary" href="#/cennik">
              Cennik usług
            </a>
            <a className="btn-secondary" href="#/szablony">
              Szablony zleceń
            </a>
          </div>
        </section>

        <section className="card mb-4" aria-labelledby="look-h">
          <h2 id="look-h" className="mb-3 text-lg font-bold">
            Wygląd i przypomnienia
          </h2>
          <SelectField
            label="Motyw"
            value={appearance.theme}
            onChange={(v) => saveNow({ theme: v as SettingsT['theme'] })}
            options={[
              { value: 'system', label: 'Jak w telefonie' },
              { value: 'jasny', label: 'Jasny' },
              { value: 'ciemny', label: 'Ciemny' },
            ]}
          />
          <Toggle label="Wysoki kontrast" hint="Czarno-biały, lepiej widoczny w słońcu." checked={appearance.highContrast} onChange={(v) => saveNow({ highContrast: v })} />
          <Toggle
            label="Przypomnienia o terminach"
            hint="Baner „dziś / jutro” i powiadomienie godzinę przed terminem (gdy aplikacja działa). Pewne przypomnienia: „Dodaj do Kalendarza Google” w zleceniu."
            checked={appearance.reminders}
            onChange={toggleReminders}
          />
        </section>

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
