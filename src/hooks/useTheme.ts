/** Stosuje motyw (jasny / ciemny / systemowy) i tryb wysokiego kontrastu z ustawień. */
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSettings } from '../db/repo';

export function useTheme() {
  const s = useLiveQuery(() => getSettings());
  const theme = s?.theme ?? 'system';
  const hc = s?.highContrast ?? false;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'ciemny' || (theme === 'system' && mq.matches);
      const root = document.documentElement;
      root.classList.toggle('dark', dark);
      root.classList.toggle('hc', hc);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#fb923c' : '#9a3412');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, hc]);
}
