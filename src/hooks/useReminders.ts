/**
 * Przypomnienia w aplikacji: co minutę sprawdza zlecenia z terminem w ciągu najbliższych 60 minut
 * i pokazuje powiadomienie systemowe (jeśli jest zgoda). Działa, gdy aplikacja jest otwarta lub w tle
 * – Android może ją uśpić, dlatego do pewnych przypomnień służy „Dodaj do kalendarza”.
 */
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { getSettings } from '../db/repo';
import { formatTime } from '../lib/format';

const notified = new Set<string>();
const LEAD_MS = 60 * 60_000;

export function useReminders() {
  const enabled = useLiveQuery(async () => (await getSettings()).reminders);

  useEffect(() => {
    if (!enabled || !('Notification' in window)) return;
    const check = async () => {
      if (Notification.permission !== 'granted') return;
      const now = Date.now();
      const jobs = await db.jobs.where('status').anyOf(['nowe', 'wycena', 'w_trakcie']).toArray();
      for (const j of jobs) {
        if (j.scheduledAt === null || notified.has(j.id + j.scheduledAt)) continue;
        if (j.scheduledAt > now && j.scheduledAt - now <= LEAD_MS) {
          notified.add(j.id + j.scheduledAt);
          const body = `O ${formatTime(j.scheduledAt)}${j.address ? ` · ${j.address}` : ''}`;
          try {
            const reg = await navigator.serviceWorker?.getRegistration();
            if (reg) await reg.showNotification(`Za chwilę: ${j.title}`, { body, tag: j.id, icon: 'pwa-192.png' });
            else new Notification(`Za chwilę: ${j.title}`, { body, tag: j.id });
          } catch {
            /* brak wsparcia – pomijamy */
          }
        }
      }
    };
    void check();
    const t = window.setInterval(check, 60_000);
    return () => window.clearInterval(t);
  }, [enabled]);
}
