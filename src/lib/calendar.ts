/** Pomocnicze funkcje kalendarza: tydzień od poniedziałku, grupowanie zleceń po dniach, linki do kalendarza. */
import type { Job } from '../db/types';
import { addDays, startOfDay } from './time';

/** Poniedziałek tygodnia zawierającego podany dzień (00:00). */
export function startOfWeek(ts: number): number {
  const d = new Date(startOfDay(ts));
  const dow = (d.getDay() + 6) % 7; // pon = 0
  return addDays(d.getTime(), -dow);
}

export function weekDays(ts: number): number[] {
  const mon = startOfWeek(ts);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

/** Zlecenia z terminem w danym dniu, posortowane po godzinie. Anulowane pomijamy. */
export function jobsOnDay(jobs: Job[], day: number): Job[] {
  const from = startOfDay(day);
  const to = addDays(from, 1);
  return jobs
    .filter((j) => j.scheduledAt !== null && j.scheduledAt >= from && j.scheduledAt < to && j.status !== 'anulowane')
    .sort((a, b) => a.scheduledAt! - b.scheduledAt!);
}

/** Zlecenia wymagające przypomnienia: termin dziś lub jutro, jeszcze niezakończone. */
export function upcomingReminders(jobs: Job[], now: number = Date.now()): { today: Job[]; tomorrow: Job[] } {
  const active = jobs.filter((j) => ['nowe', 'wycena', 'w_trakcie'].includes(j.status));
  const today = jobsOnDay(active, now);
  const tomorrow = jobsOnDay(active, addDays(startOfDay(now), 1));
  return { today, tomorrow };
}

/** Czas trwania bloku w kalendarzu: szacowane godziny, domyślnie 1 h. */
export function jobDurationMs(job: Pick<Job, 'estimatedHours'>): number {
  const h = job.estimatedHours && job.estimatedHours > 0 ? Math.min(job.estimatedHours, 12) : 1;
  return h * 3_600_000;
}

function utcStamp(ts: number): string {
  return new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Link „Dodaj do Kalendarza Google” – na Androidzie otwiera aplikację Kalendarz Google. */
export function googleCalendarLink(job: Pick<Job, 'title' | 'description' | 'address' | 'scheduledAt' | 'estimatedHours'>): string | null {
  if (job.scheduledAt === null) return null;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: job.title,
    dates: `${utcStamp(job.scheduledAt)}/${utcStamp(job.scheduledAt + jobDurationMs(job))}`,
    details: job.description,
    location: job.address,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Plik .ics (iCalendar) z przypomnieniem 60 min wcześniej – dla dowolnej aplikacji kalendarza. */
export function jobToIcs(job: Pick<Job, 'id' | 'title' | 'description' | 'address' | 'scheduledAt' | 'estimatedHours'>, now: number = Date.now()): string | null {
  if (job.scheduledAt === null) return null;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FachApp//PL',
    'BEGIN:VEVENT',
    `UID:${job.id}@fachapp`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(job.scheduledAt)}`,
    `DTEND:${utcStamp(job.scheduledAt + jobDurationMs(job))}`,
    `SUMMARY:${icsEscape(job.title)}`,
    job.description ? `DESCRIPTION:${icsEscape(job.description)}` : '',
    job.address ? `LOCATION:${icsEscape(job.address)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT60M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(job.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}
