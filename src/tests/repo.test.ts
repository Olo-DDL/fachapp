import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { FachDB } from '../db/schema';
import * as repo from '../db/repo';
import { exportBackup, importBackup, BackupError, validateBackup } from '../db/backup';

let n = 0;
beforeEach(() => {
  repo._setDb(new FachDB('test-' + n++));
});

const baseJob = {
  clientId: null,
  title: 'Malowanie',
  description: '',
  address: '',
  lat: null,
  lng: null,
  scheduledAt: null,
  price: 100000,
  estimatedHours: null,
  status: 'nowe' as const,
};

describe('repozytorium', () => {
  it('timer: start, pauza, wznowienie, auto-status, jeden timer naraz', async () => {
    const a = await repo.saveJob(baseJob);
    const b = await repo.saveJob({ ...baseJob, title: 'Drugie' });
    await repo.startTimer(a, 1000);
    expect((await repo.getDb().jobs.get(a))!.status).toBe('w_trakcie');
    await repo.stopTimer(a, 5000);
    await repo.startTimer(a, 6000);
    const stopped = await repo.startTimer(b, 9000);
    expect(stopped).toEqual([a]);
    const entriesA = await repo.getDb().timeEntries.where('jobId').equals(a).sortBy('start');
    expect(entriesA.map((e) => [e.start, e.stop])).toEqual([
      [1000, 5000],
      [6000, 9000],
    ]);
  });

  it('usunięcie zlecenia kasuje powiązane dane, a cofnięcie je przywraca', async () => {
    const id = await repo.saveJob(baseJob);
    await repo.saveExpense({ jobId: id, name: 'Farba', amount: 5000, category: 'materialy', date: 1, receipt: null });
    await repo.saveTimeEntry({ jobId: id, start: 0, stop: 1000, note: '' });
    const snap = await repo.deleteJob(id);
    expect(await repo.getDb().expenses.count()).toBe(0);
    expect(await repo.getDb().timeEntries.count()).toBe(0);
    await repo.restoreJob(snap!);
    expect(await repo.getDb().jobs.count()).toBe(1);
    expect(await repo.getDb().expenses.count()).toBe(1);
  });

  it('usunięcie klienta odpina zlecenia, cofnięcie przypina', async () => {
    const c = await repo.saveClient({ name: 'Jan', phone: '', email: '', address: '', notes: '' });
    const j = await repo.saveJob({ ...baseJob, clientId: c });
    const snap = await repo.deleteClient(c);
    expect((await repo.getDb().jobs.get(j))!.clientId).toBeNull();
    await repo.restoreClient(snap!);
    expect((await repo.getDb().jobs.get(j))!.clientId).toBe(c);
  });

  it('zmiana statusu i cofnięcie', async () => {
    const id = await repo.saveJob(baseJob);
    const prev = await repo.setJobStatus(id, 'zakonczone');
    expect((await repo.getDb().jobs.get(id))!.completedAt).not.toBeNull();
    await repo.restoreJobStatus(id, prev!);
    const j = await repo.getDb().jobs.get(id);
    expect(j!.status).toBe('nowe');
    expect(j!.completedAt).toBeNull();
  });
});

describe('kopia zapasowa', () => {
  it('eksport → import odtwarza dane (z blobami)', async () => {
    const id = await repo.saveJob(baseJob);
    await repo.saveSettings({ companyName: 'Hydro-Pol', hourlyRate: 12000 });
    const blob = new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' });
    await repo.addPhoto(id, 'przed', blob, blob);
    const file = JSON.parse(JSON.stringify(await exportBackup()));

    repo._setDb(new FachDB('test-import-' + n++));
    const summary = await importBackup(file);
    expect(summary).toMatchObject({ jobs: 1, photos: 1 });
    expect((await repo.getSettings()).companyName).toBe('Hydro-Pol');
    const photo = (await repo.getDb().photos.toArray())[0];
    expect(Array.from(new Uint8Array(await photo.blob.arrayBuffer()))).toEqual([1, 2, 3, 250]);
  });

  it('odrzuca nieprawidłowe pliki', () => {
    expect(() => validateBackup({ hello: 1 })).toThrow(BackupError);
    expect(() =>
      validateBackup({
        format: 'fachapp-backup',
        version: 1,
        data: { clients: [], jobs: [{ id: 'x', title: 't', status: 'zly', price: null, createdAt: 1 }], timeEntries: [], expenses: [], photos: [], settings: null },
      }),
    ).toThrow(/zlecenia/);
    expect(() => validateBackup({ format: 'fachapp-backup', version: 99, data: {} })).toThrow(/nowszej/);
  });
});

describe('Etap 2: dokumenty i kopia v2', () => {
  const docInput = (kind: 'wycena' | 'faktura' | 'rachunek', issueDate: number) => ({
    jobId: 'j',
    kind,
    issueDate,
    saleDate: issueDate,
    dueDate: null,
    items: [{ name: 'Usługa', qty: 1, unit: 'usł.', unitPrice: 10000, vat: 23 as const }],
    notes: '',
    buyer: { name: 'Jan', address: '', nip: '', phone: '', email: '' },
    paymentMethod: 'przelew' as const,
    paymentStatus: 'nieoplacona' as const,
    paidAmount: 0,
    quoteStatus: 'robocza' as const,
    withVat: kind !== 'rachunek',
  });
  const dec = new Date(2026, 11, 5).getTime();
  const jan = new Date(2027, 0, 3).getTime();

  it('numeracja faktur: kolejne numery, wspólna seria z rachunkami, reset co miesiąc', async () => {
    const a = await repo.createDoc(docInput('faktura', dec));
    const b = await repo.createDoc(docInput('rachunek', dec));
    const c = await repo.createDoc(docInput('faktura', jan));
    const q = await repo.createDoc(docInput('wycena', dec));
    expect([a.number, b.number, c.number]).toEqual(['FV/1/12/2026', 'FV/2/12/2026', 'FV/1/01/2027']);
    expect(q.number).toBe('WYC/1/2026');
  });

  it('usunąć można tylko ostatnią fakturę; zlecenia z fakturą nie da się usunąć', async () => {
    const jobId = await repo.saveJob(baseJob);
    const a = await repo.createDoc({ ...docInput('faktura', dec), jobId });
    const b = await repo.createDoc({ ...docInput('faktura', dec), jobId });
    await expect(repo.deleteDoc(a.id)).rejects.toThrow(/ostatnią/);
    await expect(repo.deleteJob(jobId)).rejects.toThrow(/fakturę/);
    await repo.deleteDoc(b.id);
    const c = await repo.createDoc({ ...docInput('faktura', dec), jobId });
    expect(c.number).toBe('FV/2/12/2026'); // brak luki
  });

  it('kopia v2 obejmuje cennik, dokumenty, protokoły, notatki i logo', async () => {
    const jobId = await repo.saveJob(baseJob);
    await repo.savePriceItem({ name: 'Montaż gniazdka', unit: 'szt.', price: 6000, vat: 8 });
    await repo.createDoc({ ...docInput('wycena', dec), jobId });
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    await repo.saveProtocol({ jobId, date: dec, works: 'x', remarks: '', noObjections: true, signerName: 'Jan', signature: png });
    await repo.addVoiceNote(jobId, new Blob([new Uint8Array([1, 2])], { type: 'audio/webm' }), 2000);
    await repo.saveSettings({ logo: png });
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    repo._setDb(new FachDB('test-import2-' + n++));
    await importBackup(file);
    const db = repo.getDb();
    expect(await db.priceItems.count()).toBe(1);
    expect(await db.docs.count()).toBe(1);
    expect((await db.protocols.toArray())[0].signature.size).toBe(4);
    expect((await db.voiceNotes.toArray())[0].blob.type).toBe('audio/webm');
    expect((await repo.getSettings()).logo?.size).toBe(4);
  });

  it('wczytuje kopię z wersji 1 (bez nowych sekcji)', async () => {
    const v1 = { format: 'fachapp-backup', version: 1, data: { settings: null, clients: [], jobs: [], timeEntries: [], expenses: [], photos: [] } };
    await expect(importBackup(v1)).resolves.toMatchObject({ jobs: 0, docs: 0 });
  });
});
