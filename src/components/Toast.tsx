/**
 * Powiadomienia (toast) z opcjonalnym przyciskiem „Cofnij”.
 * Ogłaszane czytnikom ekranu przez aria-live.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'error';
  undo?: () => void | Promise<void>;
}

interface ToastApi {
  show: (message: string, opts?: { undo?: () => void | Promise<void>; kind?: 'info' | 'error' }) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast poza ToastProvider');
  return ctx;
}

let globalApi: ToastApi | null = null;
/** Dostęp do toastów spoza Reacta (np. globalne łapanie błędów). */
export function toastGlobal(): ToastApi | null {
  return globalApi;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const counter = useRef(0);

  const show = useCallback<ToastApi['show']>((message, opts) => {
    window.clearTimeout(timer.current);
    const item: ToastItem = { id: ++counter.current, message, kind: opts?.kind ?? 'info', undo: opts?.undo };
    setToast(item);
    // Dłużej, gdy jest „Cofnij” – użytkownik w rękawicach potrzebuje czasu.
    timer.current = window.setTimeout(() => setToast(null), item.undo ? 7000 : 4000);
  }, []);

  const api: ToastApi = { show, error: (m) => show(m, { kind: 'error' }) };
  useEffect(() => {
    globalApi = api;
  });

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-3" aria-live="polite" role="status">
        {toast && (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl px-4 py-2 text-white shadow-lg ${
              toast.kind === 'error' ? 'bg-red-800' : 'bg-slate-900'
            }`}
          >
            <span className="flex-1 py-2">{toast.message}</span>
            {toast.undo && (
              <button
                className="min-h-12 rounded-lg px-3 font-bold text-amber-300 active:bg-white/10"
                onClick={async () => {
                  const undo = toast.undo;
                  setToast(null);
                  try {
                    await undo?.();
                    show('Przywrócono.');
                  } catch {
                    show('Nie udało się cofnąć.', { kind: 'error' });
                  }
                }}
              >
                Cofnij
              </button>
            )}
            <button className="min-h-12 min-w-12 rounded-lg active:bg-white/10" aria-label="Zamknij powiadomienie" onClick={() => setToast(null)}>
              ✕
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
