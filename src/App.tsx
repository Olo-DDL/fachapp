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
import { Calendar } from './screens/Calendar';
import { PriceList } from './screens/PriceList';
import { TemplateForm, TemplatesList } from './screens/Templates';
import { EditDoc, NewDoc } from './screens/DocEditor';
import { NewProtocol, ProtocolView } from './screens/ProtocolScreens';
import { useTheme } from './hooks/useTheme';
import { useReminders } from './hooks/useReminders';

export function App() {
  const path = useRoute();
  useTheme();
  useReminders();
  const clean = path.split('?')[0];
  let m: Record<string, string> | null;

  if (clean === '/zlecenia') return <JobsList path={path} />;
  if (clean === '/zlecenia/nowe') {
    const t = Number(queryParam(path, 'termin'));
    return <JobForm key={'new' + (t || '')} presetClientId={queryParam(path, 'klient')} presetDate={Number.isFinite(t) && t > 0 ? t : null} />;
  }
  if ((m = match('/zlecenia/:id/dokument/:series', clean))) return <NewDoc key={path} jobId={m.id} series={m.series} fromQuoteId={queryParam(path, 'z')} />;
  if ((m = match('/zlecenia/:id/protokol', clean))) return <NewProtocol key={m.id} jobId={m.id} />;
  if ((m = match('/dokumenty/:id', clean))) return <EditDoc key={m.id} id={m.id} />;
  if ((m = match('/protokoly/:id', clean))) return <ProtocolView key={m.id} id={m.id} />;
  if (clean === '/kalendarz') return <Calendar path={path} />;
  if (clean === '/cennik') return <PriceList />;
  if (clean === '/szablony') return <TemplatesList />;
  if (clean === '/szablony/nowy') return <TemplateForm key="new" />;
  if ((m = match('/szablony/:id', clean))) return <TemplateForm key={m.id} id={m.id} />;
  if ((m = match('/zlecenia/:id/edycja', clean))) return <JobForm key={m.id} id={m.id} />;
  if ((m = match('/zlecenia/:id', clean))) return <JobDetail key={m.id} id={m.id} />;
  if (clean === '/klienci') return <ClientsList path={path} />;
  if (clean === '/klienci/nowy') return <ClientForm key="new" />;
  if ((m = match('/klienci/:id/edycja', clean))) return <ClientForm key={m.id} id={m.id} />;
  if (clean === '/statystyki') return <Stats path={path} />;
  if (clean === '/ustawienia') return <Settings path={path} />;
  return <NotFound what="Ta strona" back="/zlecenia" />;
}
