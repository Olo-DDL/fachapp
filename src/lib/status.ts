/** Przejścia statusów zlecenia. */
import type { Job, JobStatus } from '../db/types';

/** Następny „naturalny” status – do szybkiej zmiany jednym tapnięciem. */
export function nextStatus(s: JobStatus): JobStatus | null {
  switch (s) {
    case 'nowe':
      return 'wycena';
    case 'wycena':
      return 'w_trakcie';
    case 'w_trakcie':
      return 'zakonczone';
    case 'zakonczone':
      return 'rozliczone';
    default:
      return null;
  }
}

/**
 * Zwraca zmiany pól przy zmianie statusu.
 * completedAt ustawiamy przy pierwszym przejściu na zakończone/rozliczone,
 * a czyścimy po cofnięciu do wcześniejszego statusu lub anulowaniu.
 */
export function applyStatus(job: Pick<Job, 'status' | 'completedAt'>, status: JobStatus, now: number = Date.now()): Pick<Job, 'status' | 'completedAt'> {
  const done = status === 'zakonczone' || status === 'rozliczone';
  if (done) return { status, completedAt: job.completedAt ?? now };
  return { status, completedAt: null };
}
