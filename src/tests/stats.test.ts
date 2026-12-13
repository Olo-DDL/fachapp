import { describe, expect, it } from 'vitest';
import { computeStats } from '../lib/stats';
import type { Expense, Job, TimeEntry } from '../db/types';

const H = 3_600_000;
const day = (d: number, h = 12) => new Date(2026, 5, d, h).getTime(); // czerwiec 2026
const NOW = day(30, 18);

function job(p: Partial<Job>): Job {
  return {
    id: 'j',
    clientId: null,
    title: 'Test',
    description: '',
    address: '',
    lat: null,
    lng: null,
    status: 'zakonczone',
    createdAt: day(1),
    updatedAt: day(1),
    scheduledAt: null,
    completedAt: day(29),
    price: null,
    estimatedHours: null,
    ...p,
  };
}
const entry = (jobId: string, start: number, hours: number): TimeEntry => ({
  id: jobId + start,
  jobId,
  start,
  stop: start + hours * H,
  note: '',
});
const expense = (jobId: string, amount: number, date: number): Expense => ({
  id: jobId + date + amount,
  jobId,
  name: 'x',
  amount,
  category: 'materialy',
  date,
  receipt: null,
});

describe('computeStats', () => {
  const jobs = [
    job({ id: 'a', price: 100000, completedAt: day(29) }), // 1000 zł, w 7 dniach
    job({ id: 'b', price: null, completedAt: day(28), status: 'rozliczone' }), // 3 h × 100 zł
    job({ id: 'c', price: 50000, completedAt: day(10) }), // poza 7 dniami, w 30 dniach
    job({ id: 'd', price: 99999, status: 'anulowane', completedAt: null }), // brak przychodu
    job({ id: 'e', price: 70000, status: 'w_trakcie', completedAt: null }), // nie zakończone
  ];
  const entries = [entry('a', day(29, 8), 4), entry('b', day(27, 8), 1), entry('b', day(28, 8), 2), entry('c', day(10, 8), 5)];
  const expenses = [expense('a', 20000, day(29)), expense('d', 5000, day(26)), expense('c', 10000, day(10))];
  const input = { jobs, entries, expenses, hourlyRate: 10000 };

  it('7 dni: przychód, koszty, zysk, godziny', () => {
    const s = computeStats(input, 7, NOW);
    expect(s.revenue).toBe(100000 + 30000);
    expect(s.costs).toBe(25000); // także koszt anulowanego zlecenia
    expect(s.profit).toBe(105000);
    expect(s.workedMs).toBe(7 * H);
    expect(s.profitPerHour).toBe(15000);
    expect(s.jobsCompleted).toBe(2);
    expect(s.days).toHaveLength(7);
  });

  it('30 dni obejmuje starsze zlecenie', () => {
    const s = computeStats(input, 30, NOW);
    expect(s.revenue).toBe(180000);
    expect(s.costs).toBe(35000);
    expect(s.jobsCompleted).toBe(3);
    expect(s.days).toHaveLength(30);
  });

  it('przypisuje kwoty do właściwych dni', () => {
    const s = computeStats(input, 7, NOW);
    const d29 = s.days.find((d) => d.day === new Date(2026, 5, 29).getTime())!;
    const d28 = s.days.find((d) => d.day === new Date(2026, 5, 28).getTime())!;
    expect(d29.revenue).toBe(100000);
    expect(d29.costs).toBe(20000);
    expect(d28.revenue).toBe(30000);
    expect(s.days[s.days.length - 1].day).toBe(new Date(2026, 5, 30).getTime());
  });

  it('pusta baza = zera, zysk/h null', () => {
    const s = computeStats({ jobs: [], entries: [], expenses: [], hourlyRate: 10000 }, 7, NOW);
    expect(s.revenue).toBe(0);
    expect(s.profit).toBe(0);
    expect(s.profitPerHour).toBeNull();
  });
});
