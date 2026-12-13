/** Baner na liście zleceń: zlecenia zaplanowane na dziś i jutro. */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { getSettings } from '../db/repo';
import { upcomingReminders } from '../lib/calendar';
import { formatTime } from '../lib/format';
import { Icon } from './Icon';
import { plural } from '../lib/slownie';

export function RemindersBanner() {
  const data = useLiveQuery(async () => {
    const s = await getSettings();
    if (!s.reminders) return null;
    return upcomingReminders(await db.jobs.toArray());
  });
  if (!data || (data.today.length === 0 && data.tomorrow.length === 0)) return null;
  const next = data.today.find((j) => j.scheduledAt! > Date.now()) ?? data.today[0];
  return (
    <a href="#/kalendarz" className="card mb-3 flex items-center gap-3 border-l-8 border-brand-700 active:bg-slate-50" aria-label="Przypomnienie o zleceniach, otwórz kalendarz">
      <Icon name="clock" className="h-8 w-8 shrink-0 text-brand-700" />
      <span className="flex-1">
        {data.today.length > 0 && (
          <span className="block font-bold">
            Dziś: {data.today.length} {plural(data.today.length, ['zlecenie', 'zlecenia', 'zleceń'])} · {formatTime(next.scheduledAt!)} {next.title}
          </span>
        )}
        {data.tomorrow.length > 0 && (
          <span className="block text-slate-800">
            Jutro: {data.tomorrow.length} · pierwsze o {formatTime(data.tomorrow[0].scheduledAt!)}
          </span>
        )}
      </span>
    </a>
  );
}
