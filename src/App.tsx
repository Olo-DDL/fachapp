/** Główny komponent: routing między ekranami. */
import { match, queryParam, useRoute } from './hooks/useRoute';
import { JobsList } from './screens/JobsList';
import { JobForm } from './screens/JobForm';
import { JobDetail } from './screens/JobDetail';
import { ClientsList } from './screens/ClientsList';
import { ClientForm } from './screens/ClientForm';
import { Stats } from './screens/Stats';
import { Settings } from './screens/Settings';
import { NotFound } from './components/Layout';

export function App() {
  const path = useRoute();
  const clean = path.split('?')[0];
  let m: Record<string, string> | null;

  if (clean === '/zlecenia') return <JobsList path={path} />;
  if (clean === '/zlecenia/nowe') return <JobForm key="new" presetClientId={queryParam(path, 'klient')} />;
  if ((m = match('/zlecenia/:id/edycja', clean))) return <JobForm key={m.id} id={m.id} />;
  if ((m = match('/zlecenia/:id', clean))) return <JobDetail key={m.id} id={m.id} />;
  if (clean === '/klienci') return <ClientsList path={path} />;
  if (clean === '/klienci/nowy') return <ClientForm key="new" />;
  if ((m = match('/klienci/:id/edycja', clean))) return <ClientForm key={m.id} id={m.id} />;
  if (clean === '/statystyki') return <Stats path={path} />;
  if (clean === '/ustawienia') return <Settings path={path} />;
  return <NotFound what="Ta strona" back="/zlecenia" />;
}
