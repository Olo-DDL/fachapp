/**
 * Prosty router oparty o hash (#/zlecenia/123). Działa na każdym hostingu statycznym
 * i offline, bez konfiguracji przekierowań serwera.
 */
import { useEffect, useState } from 'react';

export function currentPath(): string {
  const h = window.location.hash.replace(/^#/, '');
  return h || '/zlecenia';
}

export function useRoute(): string {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const onChange = () => {
      setPath(currentPath());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path;
}

export function navigate(path: string, replace = false) {
  if (replace) {
    window.location.replace('#' + path);
  } else {
    window.location.hash = path;
  }
}

/** Powrót: jeśli jest historia w aplikacji – wstecz, w przeciwnym razie na podaną ścieżkę. */
export function goBack(fallback: string) {
  if (window.history.length > 1) window.history.back();
  else navigate(fallback, true);
}

/** Dopasowuje ścieżkę do wzorca z parametrami, np. '/zlecenia/:id'. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/');
  const a = path.split('?')[0].split('/');
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

/** Odczyt parametru zapytania z hasha, np. #/zlecenia/nowe?klient=abc */
export function queryParam(path: string, name: string): string | null {
  const q = path.split('?')[1];
  if (!q) return null;
  return new URLSearchParams(q).get(name);
}
