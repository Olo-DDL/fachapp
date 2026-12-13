/** Baza IndexedDB (Dexie). Wersjonowanie schematu – przy zmianach dodaj kolejne db.version(n). */
import Dexie, { type EntityTable } from 'dexie';
import type { Client, Expense, Job, Photo, Settings, TimeEntry } from './types';

export class FachDB extends Dexie {
  clients!: EntityTable<Client, 'id'>;
  jobs!: EntityTable<Job, 'id'>;
  timeEntries!: EntityTable<TimeEntry, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  photos!: EntityTable<Photo, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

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
  }
}

export const db = new FachDB();
