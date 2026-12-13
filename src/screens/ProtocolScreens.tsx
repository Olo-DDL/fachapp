/** Protokół odbioru: formularz z podpisem klienta na ekranie, podgląd i PDF. */
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { deleteProtocol, getSettings, restoreProtocol, saveProtocol } from '../db/repo';
import { Header, Loading, NotFound, Page } from '../components/Layout';
import { TextArea, TextField } from '../components/Field';
import { SignaturePad, type SignaturePadHandle } from '../components/SignaturePad';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { navigate } from '../hooks/useRoute';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { buyerFromClient } from '../lib/docDefaults';
import { formatDate } from '../lib/format';
import { fromDateInput, toDateInput } from '../lib/time';
import { humanError } from '../lib/errors';
import { protocolPdf } from '../lib/pdfService';
import { openBlob, shareOrDownload } from '../lib/share';

export function NewProtocol({ jobId }: { jobId: string }) {
  const toast = useToast();
  const pad = useRef<SignaturePadHandle>(null);
  const ctx = useLiveQuery(async () => {
    const job = await db.jobs.get(jobId);
    if (!job) return null;
    const client = job.clientId ? await db.clients.get(job.clientId) : undefined;
    return { job, client };
  }, [jobId]);
  const [form, setForm] = useState<{ date: string; works: string; remarks: string; noObjections: boolean; signerName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (ctx === null) return <NotFound what="Zlecenie" back="/zlecenia" />;
  if (!ctx) return <Loading />;
  const f = form ?? {
    date: toDateInput(Date.now()),
    works: [ctx.job.title, ctx.job.description].filter(Boolean).join('\n'),
    remarks: '',
    noObjections: true,
    signerName: ctx.client?.name ?? '',
  };
  const set = (patch: Partial<typeof f>) => setForm({ ...f, ...patch });

  async function submit() {
    if (f.works.trim().length < 3) return setError('Opisz zakres wykonanych prac.');
    if (f.signerName.trim().length < 2) return setError('Podaj imię i nazwisko osoby odbierającej.');
    if (!pad.current || pad.current.isEmpty()) return setError('Poproś klienta o podpis w ramce.');
    if (!f.noObjections && f.remarks.trim().length < 3) return setError('Wpisz zastrzeżenia klienta.');
    setError(null);
    setSaving(true);
    try {
      const signature = await pad.current.toBlob();
      const id = await saveProtocol({
        jobId,
        date: fromDateInput(f.date) ?? Date.now(),
        works: f.works.trim(),
        remarks: f.remarks.trim(),
        noObjections: f.noObjections,
        signerName: f.signerName.trim(),
        signature,
      });
      toast.show('Zapisano protokół z podpisem.');
      navigate(`/protokoly/${id}`, true);
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się zapisać protokołu.'));
      setSaving(false);
    }
  }

  return (
    <>
      <Header title="Protokół odbioru" back={`/zlecenia/${jobId}`} />
      <Page>
        <div className="card mb-3">
          <p className="mb-3 font-semibold">{ctx.job.title}</p>
          <TextField label="Data odbioru" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
          <TextArea label="Zakres wykonanych prac *" value={f.works} onChange={(e) => set({ works: e.target.value })} rows={4} />
          <fieldset className="mb-4">
            <legend className="label">Odbiór</legend>
            <div className="grid grid-cols-2 gap-2">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" aria-pressed={f.noObjections === v} className={`btn border-2 ${f.noObjections === v ? 'border-brand-700 bg-brand-100' : 'border-slate-300 bg-white'}`} onClick={() => set({ noObjections: v })}>
                  {v ? 'Bez zastrzeżeń' : 'Z zastrzeżeniami'}
                </button>
              ))}
            </div>
          </fieldset>
          <TextArea label={f.noObjections ? 'Uwagi (opcjonalnie)' : 'Zastrzeżenia klienta *'} value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          <TextField label="Odbiera (imię i nazwisko) *" value={f.signerName} onChange={(e) => set({ signerName: e.target.value })} />
        </div>

        <div className="card mb-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold">Podpis klienta</h2>
            <button type="button" className="btn-ghost text-brand-700" onClick={() => pad.current?.clear()}>
              Wyczyść
            </button>
          </div>
          <SignaturePad ref={pad} label="Pole podpisu klienta – podpisz palcem" />
          <p className="mt-2 text-sm text-slate-700">Podaj telefon klientowi, żeby podpisał się palcem w ramce. Najlepiej obróć ekran poziomo.</p>
        </div>

        {error && (
          <p className="mb-3 font-semibold text-red-700" role="alert">
            {error}
          </p>
        )}
        <button className="btn-primary w-full text-lg" onClick={submit} disabled={saving}>
          {saving ? 'Zapisywanie…' : 'Zapisz protokół'}
        </button>
      </Page>
    </>
  );
}

export function ProtocolView({ id }: { id: string }) {
  const toast = useToast();
  const ctx = useLiveQuery(async () => {
    const p = await db.protocols.get(id);
    if (!p) return null;
    const job = await db.jobs.get(p.jobId);
    const client = job?.clientId ? await db.clients.get(job.clientId) : undefined;
    return { p, job, client };
  }, [id]);
  const sigUrl = useBlobUrl(ctx?.p.signature);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (ctx === null) return <NotFound what="Protokół" back="/zlecenia" />;
  if (!ctx) return <Loading />;
  const { p, job, client } = ctx;

  async function pdf(mode: 'preview' | 'share') {
    setBusy(true);
    try {
      const blob = await protocolPdf(p, { title: job?.title ?? '', address: job?.address ?? '' }, buyerFromClient(client), await getSettings());
      if (mode === 'preview') {
        if (!openBlob(blob)) toast.error('Przeglądarka zablokowała podgląd. Użyj „Udostępnij”.');
      } else {
        const r = await shareOrDownload(blob, `protokol-odbioru-${toDateInput(p.date)}.pdf`, 'Protokół odbioru prac');
        if (r === 'downloaded') toast.show('Zapisano PDF w Pobranych.');
      }
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się utworzyć PDF.'));
    } finally {
      setBusy(false);
    }
  }

  async function doDelete() {
    setConfirm(false);
    try {
      const removed = await deleteProtocol(p.id);
      navigate(`/zlecenia/${p.jobId}`, true);
      toast.show('Usunięto protokół.', { undo: removed ? () => restoreProtocol(removed) : undefined });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  return (
    <>
      <Header
        title="Protokół odbioru"
        back={`/zlecenia/${p.jobId}`}
        actions={
          <button className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Usuń protokół" onClick={() => setConfirm(true)}>
            <Icon name="trash" />
          </button>
        }
      />
      <Page>
        <div className="card mb-3 grid grid-cols-2 gap-2">
          <button className="btn-secondary" onClick={() => pdf('preview')} disabled={busy}>
            Podgląd PDF
          </button>
          <button className="btn-primary" onClick={() => pdf('share')} disabled={busy}>
            <Icon name="upload" /> Udostępnij
          </button>
        </div>
        <div className="card">
          <p className="text-sm text-slate-700">Data odbioru</p>
          <p className="mb-2 font-semibold">{formatDate(p.date)}</p>
          <p className="text-sm text-slate-700">Zakres prac</p>
          <p className="mb-2 whitespace-pre-wrap">{p.works}</p>
          <p className="text-sm text-slate-700">Odbiór</p>
          <p className="mb-2 font-semibold">{p.noObjections ? 'Bez zastrzeżeń' : 'Z zastrzeżeniami'}</p>
          {p.remarks && (
            <>
              <p className="text-sm text-slate-700">Uwagi</p>
              <p className="mb-2 whitespace-pre-wrap">{p.remarks}</p>
            </>
          )}
          <p className="text-sm text-slate-700">Podpis: {p.signerName}</p>
          {sigUrl && <img src={sigUrl} alt={`Podpis: ${p.signerName}`} className="mt-1 w-full rounded-xl border-2 border-slate-200 bg-[#fff]" />}
        </div>
      </Page>
      <ConfirmDialog open={confirm} title="Usunąć protokół?" message="Protokół z podpisem zostanie usunięty. Przez chwilę możesz to cofnąć." confirmLabel="Usuń" danger onConfirm={doDelete} onCancel={() => setConfirm(false)} />
    </>
  );
}
