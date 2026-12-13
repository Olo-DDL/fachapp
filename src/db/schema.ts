/** Baza IndexedDB (Dexie). Wersjonowanie schematu – przy zmianach dodaj kolejne db.version(n). */
import Dexie, { type EntityTable } from 'dexie';
import type { Client, Doc, Expense, Job, JobTemplate, Photo, PriceItem, Protocol, Settings, TimeEntry, VoiceNote } from './types';

export class FachDB extends Dexie {
  clients!: EntityTable<Client, 'id'>;
  jobs!: EntityTable<Job, 'id'>;
  timeEntries!: EntityTable<TimeEntry, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  photos!: EntityTable<Photo, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  priceItems!: EntityTable<PriceItem, 'id'>;
  templates!: EntityTable<JobTemplate, 'id'>;
  docs!: EntityTable<Doc, 'id'>;
  protocols!: EntityTable<Protocol, 'id'>;
  voiceNotes!: EntityTable<VoiceNote, 'id'>;

  constructor(name = 'fachapp') {
    super(name);
    this.version(1).stores({
      clients: 'id, name, updatedAt',
      jobs: 'id, clientId, status, createdAt, updatedAt, completedAt',
      timeEntries: 'id, jobId, start, stop',
      expenses: 'id, jobId, date',
      photos: 'id, jobId, type, createdAt',
      settings: 'id',
    });
    // v2 (Etap 2): cennik, szablony, dokumenty, protokoły, notatki głosowe. Istniejące dane zostają.
    this.version(2).stores({
      priceItems: 'id, name',
      templates: 'id, name',
      docs: 'id, jobId, kind, [kind+period], issueDate, paymentStatus',
      protocols: 'id, jobId',
      voiceNotes: 'id, jobId',
    });
  }
}

export const db = new FachDB();
