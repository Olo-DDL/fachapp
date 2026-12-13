/**
 * Statystyki za okres N dni (7 / 30), liczone w czasie lokalnym.
 *
 * Zasady (uzgodnione z użytkownikiem):
 * - Przychód zlecenia trafia na dzień `completedAt` (pierwsze przejście na „zakończone”/„rozliczone”).
 *   Zlecenia anulowane nie dają przychodu.
 * - Przychód = cena netto, a gdy jej brak: wszystkie godziny zlecenia × stawka.
 * - Koszty liczone wg daty kosztu (`expense.date`), także dla zleceń anulowanych.
 * - Godziny w okresie = sesje timera rozpoczęte w okresie. Zysk/h = zysk okresu / godziny okresu.
 */
import type { Expense, Job, TimeEntry } from '../db/types';
import { jobRevenue, profit, profitPerHour } from './money';
import { addDays, startOfDay, totalDuration } from './time';

export interface DayStat {
  day: number; // początek dnia (ms)
  revenue: number;
  costs: number;
}

export interface PeriodStats {
  from: number;
  to: number; // wyłącznie
  revenue: number;
  costs: number;
  profit: number;
  workedMs: number;
  profitPerHour: number | null;
  jobsCompleted: number;
  days: DayStat[];
}

const REVENUE_STATUSES = new Set(['zakonczone', 'rozliczone']);

export function computeStats(
  input: { jobs: Job[]; entries: TimeEntry[]; expenses: Expense[]; hourlyRate: number },
  daysCount: number,
  now: number = Date.now(),
): PeriodStats {
  const to = addDays(startOfDay(now), 1);
  const from = addDays(to, -daysCount);

  // Przygotuj kubełki dni.
  const days: DayStat[] = [];
  const index = new Map<number, DayStat>();
  for (let i = 0; i < daysCount; i++) {
    const d: DayStat = { day: addDays(from, i), revenue: 0, costs: 0 };
    days.push(d);
    index.set(d.day, d);
  }

  // Czas pracy pogrupowany wg zlecenia (do przychodu z godzin).
  const entriesByJob = new Map<string, TimeEntry[]>();
  for (const e of input.entries) {
    const list = entriesByJob.get(e.jobId) ?? [];
    list.push(e);
    entriesByJob.set(e.jobId, list);
  }

  let revenue = 0;
  let jobsCompleted = 0;
  for (const job of input.jobs) {
    if (!REVENUE_STATUSES.has(job.status) || job.completedAt === null) continue;
    if (job.completedAt < from || job.completedAt >= to) continue;
    const r = jobRevenue(job, totalDuration(entriesByJob.get(job.id) ?? [], now), input.hourlyRate);
    revenue += r;
    jobsCompleted++;
    const bucket = index.get(startOfDay(job.completedAt));
    if (bucket) bucket.revenue += r;
  }

  let costs = 0;
  for (const ex of input.expenses) {
    if (ex.date < from || ex.date >= to) continue;
    costs += ex.amount;
    const bucket = index.get(startOfDay(ex.date));
    if (bucket) bucket.costs += ex.amount;
  }

  const workedMs = totalDuration(
    input.entries.filter((e) => e.start >= from && e.start < to),
    now,
  );
  const p = profit(revenue, costs);

  return {
    from,
    to,
    revenue,
    costs,
    profit: p,
    workedMs,
    profitPerHour: profitPerHour(p, workedMs),
    jobsCompleted,
    days,
  };
}
