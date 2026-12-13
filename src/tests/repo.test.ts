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
    ).toThrow(/zleceń|jobs/);
    expect(() => validateBackup({ format: 'fachapp-backup', version: 99, data: {} })).toThrow(/nowszej/);
  });
});
