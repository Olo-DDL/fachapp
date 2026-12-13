/** Punkt wejścia: sprawdzenie IndexedDB, trwały zapis, globalna obsługa błędów, Service Worker. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider, toastGlobal } from './components/Toast';
import { db } from './db/schema';
import { humanError } from './lib/errors';

// Żaden nieobsłużony wyjątek nie zatrzymuje aplikacji – pokazujemy komunikat.
window.addEventListener('unhandledrejection', (e) => {
  console.error('[FachApp]', e.reason);
  toastGlobal()?.error(humanError(e.reason));
  e.preventDefault();
});
window.addEventListener('error', (e) => {
  console.error('[FachApp]', e.error);
});

const root = createRoot(document.getElementById('root')!);

function Fatal({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-md p-6 text-center" role="alert">
      <h1 className="mb-2 text-2xl font-bold">Nie można uruchomić FachApp</h1>
      <p className="text-slate-800">{message}</p>
    </div>
  );
}

async function start() {
  try {
    await db.open();
  } catch (err) {
    root.render(
      <Fatal message={`${humanError(err, 'Ta przeglądarka nie pozwala zapisywać danych (np. tryb prywatny).')} Otwórz aplikację w Chrome w zwykłym trybie.`} />,
    );
    return;
  }
  // Prośba o trwały zapis – chroni dane przed automatycznym czyszczeniem przez przeglądarkę.
  navigator.storage?.persist?.().catch(() => undefined);

  root.render(
    <StrictMode>
      <ErrorBoundary>
        <ToastProvider>
          <App />
        </ToastProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

void start();

registerSW({
  immediate: true,
  onOfflineReady() {
    toastGlobal()?.show('Aplikacja gotowa do pracy bez internetu.');
  },
});
