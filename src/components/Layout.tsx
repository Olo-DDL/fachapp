/** Wspólne elementy układu: nagłówek, dolna nawigacja, FAB, stany pustych list / ładowania / błędu. */
import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { goBack } from '../hooks/useRoute';

export function Header({ title, back, actions }: { title: string; back?: string; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center gap-1 bg-brand-700 px-2 text-white shadow">
      {back && (
        <button className="btn min-w-12 px-2 text-white active:bg-white/10" aria-label="Wstecz" onClick={() => goBack(back)}>
          <Icon name="back" className="h-7 w-7" />
        </button>
      )}
      <h1 className={`flex-1 truncate text-xl font-bold ${back ? '' : 'pl-2'}`}>{title}</h1>
      {actions}
    </header>
  );
}

const NAV: { path: string; label: string; icon: IconName }[] = [
  { path: '/zlecenia', label: 'Zlecenia', icon: 'briefcase' },
  { path: '/kalendarz', label: 'Kalendarz', icon: 'calendar' },
  { path: '/klienci', label: 'Klienci', icon: 'users' },
  { path: '/statystyki', label: 'Statystyki', icon: 'chart' },
  { path: '/ustawienia', label: 'Ustawienia', icon: 'settings' },
];

export function BottomNav({ path }: { path: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Główna nawigacja">
      <ul className="mx-auto flex max-w-2xl">
        {NAV.map((n) => {
          const active = path.startsWith(n.path);
          return (
            <li key={n.path} className="flex-1">
              <a
                href={'#' + n.path}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold ${
                  active ? 'text-brand-700' : 'text-slate-700'
                }`}
              >
                <span className={`rounded-full px-3 py-1 ${active ? 'bg-brand-100' : ''}`}>
                  <Icon name={n.icon} />
                </span>
                {n.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Fab({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      aria-label={label}
      className="fixed right-4 bottom-24 z-30 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-lg active:bg-brand-800"
    >
      <Icon name="plus" className="h-8 w-8" />
    </a>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-2xl px-3 pt-3 pb-44">{children}</main>;
}

export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 rounded-full bg-slate-200 p-4 text-slate-700">
        <Icon name={icon} className="h-10 w-10" />
      </span>
      <p className="text-lg font-bold">{title}</p>
      {text && <p className="mt-1 text-slate-700">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Loading({ label = 'Wczytywanie…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-slate-700" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-4 border-slate-300 border-t-brand-700" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card my-4 flex flex-col items-center gap-3 text-center" role="alert">
      <Icon name="alert" className="h-10 w-10 text-red-700" />
      <p className="font-semibold">{message}</p>
      {onRetry && (
        <button className="btn-secondary" onClick={onRetry}>
          Spróbuj ponownie
        </button>
      )}
    </div>
  );
}

export function NotFound({ what, back }: { what: string; back: string }) {
  return (
    <>
      <Header title="Nie znaleziono" back={back} />
      <Page>
        <EmptyState icon="alert" title={`${what} nie istnieje`} text="Mogło zostać usunięte." action={<a className="btn-primary" href={'#' + back}>Wróć</a>} />
      </Page>
    </>
  );
}
